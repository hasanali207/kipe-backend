import { Prisma, QuoteService, QuoteStatus, UserRole } from "@prisma/client";
import httpStatus from "http-status";
import { paginationHelper } from "../../../helpers/paginationHelper";
import { escapeHtml, sendEmail } from "../../../helpers/sendEmail";
import { verifyTurnstile } from "../../../helpers/verifyTurnstile";
import prisma from "../../../shared/prisma";
import ApiError from "../../errors/ApiErrors";
import { IPaginationOptions } from "../../interfaces/pagination";
import { STAFF } from "../rbac/roles";
import {
  CLOSED_STATUSES,
  CUSTOMER_SEQUENCE_KEY,
  DUPLICATE_WINDOW_MS,
  MAX_QUOTES_PER_IP_PER_DAY,
  OPEN_STATUSES,
  QUOTE_PREFIX,
  QUOTE_SEARCHABLE_FIELDS,
  QUOTE_SEQUENCE_KEY,
  QUOTE_SERVICE_LABEL,
  QUOTE_SERVICES,
  QUOTE_SORTABLE_FIELDS,
  QuoteRequestMessages,
  QuoteServiceValue,
} from "./quoteRequest.constant";
import {
  TCreateQuoteRequestPayload,
  TUpdateQuoteRequestPayload,
} from "./quoteRequest.validation";

type Actor = { id: string; role: UserRole };

const FRONTEND_URL = (
  process.env.FRONTEND_URL || "http://localhost:3000"
).replace(/\/$/, "");
const DAY_MS = 24 * 60 * 60 * 1000;

const listInclude = {
  assignedTo: { select: { id: true, name: true, email: true } },
  customer: { select: { id: true, customerNumber: true, name: true } },
} satisfies Prisma.QuoteRequestInclude;

// ---------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------

const companyInfo = async () => {
  const setting = await prisma.companySetting.findUnique({
    where: { id: "default" },
    select: { companyName: true, email: true, phone: true },
  });

  return {
    name: setting?.companyName || "COTEX",
    email: setting?.email || null,
    phone: setting?.phone || null,
  };
};

const digitsOf = (value: string) => value.replace(/\D/g, "");

// "+237 696 65 81 57" -> "+237696658157"
const normalizePhone = (value: string) => {
  const trimmed = value.trim();
  return `${trimmed.startsWith("+") ? "+" : ""}${digitsOf(trimmed)}`;
};

// DEV-000001
const nextQuoteNumber = async (tx: Prisma.TransactionClient) => {
  const sequence = await tx.sequence.upsert({
    where: { key: QUOTE_SEQUENCE_KEY },
    update: { lastValue: { increment: 1 } },
    create: { key: QUOTE_SEQUENCE_KEY, lastValue: 1 },
  });

  return `${QUOTE_PREFIX}-${String(sequence.lastValue).padStart(6, "0")}`;
};

// Same rules as the customer module (CUS-000001), and skips numbers already used
const nextCustomerNumber = async (tx: Prisma.TransactionClient) => {
  const setting = await tx.companySetting.findUnique({
    where: { id: "default" },
    select: { customerPrefix: true },
  });

  const prefix = setting?.customerPrefix || "CUS";

  for (let attempt = 0; attempt < 50; attempt += 1) {
    const sequence = await tx.sequence.upsert({
      where: { key: CUSTOMER_SEQUENCE_KEY },
      update: { lastValue: { increment: 1 } },
      create: { key: CUSTOMER_SEQUENCE_KEY, lastValue: 1 },
    });

    const number = `${prefix}-${String(sequence.lastValue).padStart(6, "0")}`;
    const taken = await tx.customer.findUnique({
      where: { customerNumber: number },
      select: { id: true },
    });

    if (!taken) return number;
  }

  throw new ApiError(
    httpStatus.INTERNAL_SERVER_ERROR,
    "Could not create a customer number",
  );
};

const dateOrNull = (value?: string | null) => {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

// older website forms sent { type, qty } instead of { service, weightKg }
const legacyService = (type?: string): QuoteServiceValue | null => {
  const value = String(type || "").toUpperCase();
  return (QUOTE_SERVICES as readonly string[]).includes(value)
    ? (value as QuoteServiceValue)
    : null;
};

const serviceLabel = (service: QuoteServiceValue, locale: "EN" | "FR") =>
  QUOTE_SERVICE_LABEL[service]?.[locale] ?? service;

// Customers that look like the person who asked (same email, or same last 8 phone digits)
const findMatchingCustomers = async (email: string | null, phone: string) => {
  const digits = digitsOf(phone);

  return prisma.customer.findMany({
    where: {
      OR: [
        ...(email
          ? [{ email: { equals: email, mode: "insensitive" as const } }]
          : []),
        ...(digits.length >= 8
          ? [{ phone: { contains: digits.slice(-8) } }]
          : []),
      ],
    },
    select: {
      id: true,
      customerNumber: true,
      name: true,
      companyName: true,
      email: true,
      phone: true,
      city: true,
      isActive: true,
    },
    take: 5,
  });
};

const sendBestEffort = async (mails: Promise<unknown>[]) => {
  const results = await Promise.allSettled(mails);

  for (const result of results) {
    if (result.status === "rejected")
      console.error("[quoteRequest] email failed", result.reason);
  }
};

// ===============================
// PUBLIC: the website form
// ===============================

const create = async (
  payload: TCreateQuoteRequestPayload,
  meta: { ip?: string; userAgent?: string },
) => {
  const locale = payload.locale === "EN" ? "EN" : "FR";
  const done = {
    message:
      locale === "EN"
        ? QuoteRequestMessages.SUBMITTED_EN
        : QuoteRequestMessages.SUBMITTED_FR,
    quoteNumber: null as string | null,
  };

  // bots fill every field, people never see this one
  if (payload.website && payload.website.trim()) return done;

  await verifyTurnstile(payload.turnstileToken, meta.ip);

  const phone = normalizePhone(payload.phone);
  const service = (payload.service ??
    legacyService(payload.type) ??
    "OTHER") as QuoteServiceValue;

  // simple flood guard (a real rate limiter is also on the route)
  if (meta.ip) {
    const recent = await prisma.quoteRequest.count({
      where: {
        ipAddress: meta.ip,
        createdAt: { gte: new Date(Date.now() - DAY_MS) },
      },
    });
    if (recent >= MAX_QUOTES_PER_IP_PER_DAY) return done;
  }

  // the same person pressed "send" twice
  const duplicate = await prisma.quoteRequest.findFirst({
    where: {
      phone,
      service: service as QuoteService,
      createdAt: { gte: new Date(Date.now() - DUPLICATE_WINDOW_MS) },
    },
    select: { quoteNumber: true },
  });
  if (duplicate) return { ...done, quoteNumber: duplicate.quoteNumber };

  const weightKg =
    payload.weightKg ??
    (payload.qty !== undefined ? Number(payload.qty) || null : null);

  const request = await prisma.$transaction(async (tx) => {
    const quoteNumber = await nextQuoteNumber(tx);

    return tx.quoteRequest.create({
      data: {
        quoteNumber,
        status: QuoteStatus.NEW,
        service: service as QuoteService,
        name: payload.name.trim(),
        companyName: payload.companyName,
        email: payload.email ?? null,
        phone,
        origin: payload.origin,
        destination: payload.destination,
        weightKg,
        volumeM3: payload.volumeM3,
        packageCount:
          payload.packageCount !== null && payload.packageCount !== undefined
            ? Math.round(payload.packageCount)
            : null,
        goodsDescription: payload.goodsDescription,
        details: payload.details,
        preferredDate: dateOrNull(payload.preferredDate),
        locale,
        source: payload.source,
        ipAddress: meta.ip || null,
        userAgent: meta.userAgent?.slice(0, 300) || null,
      },
    });
  });

  // emails are best effort: the request is saved either way
  const company = await companyInfo();
  const label = serviceLabel(service, locale);
  const mails: Promise<unknown>[] = [];

  if (request.email) {
    const fr = locale === "FR";

    mails.push(
      sendEmail({
        to: request.email,
        subject: fr
          ? `${company.name} : votre demande de cotation ${request.quoteNumber}`
          : `${company.name}: your quote request ${request.quoteNumber}`,
        text: fr
          ? `Bonjour ${request.name},\n\nNous avons bien reçu votre demande de cotation (${label}). ` +
            `Votre numéro de demande est ${request.quoteNumber}. Notre équipe vous recontacte très bientôt.` +
            (company.phone
              ? `\n\nBesoin d'aide ? Appelez-nous au ${company.phone}.`
              : "") +
            `\n\n${company.name}`
          : `Hello ${request.name},\n\nWe received your quote request (${label}). ` +
            `Your request number is ${request.quoteNumber}. Our team will contact you shortly.` +
            (company.phone
              ? `\n\nNeed help? Call us on ${company.phone}.`
              : "") +
            `\n\n${company.name}`,
        html: fr
          ? `<p>Bonjour ${escapeHtml(request.name)},</p>` +
            `<p>Nous avons bien reçu votre demande de cotation (<strong>${escapeHtml(label)}</strong>).</p>` +
            `<p>Votre numéro de demande : <strong>${request.quoteNumber}</strong>. Notre équipe vous recontacte très bientôt.</p>` +
            (company.phone
              ? `<p>Besoin d'aide ? Appelez-nous au ${escapeHtml(company.phone)}.</p>`
              : "") +
            `<p>${escapeHtml(company.name)}</p>`
          : `<p>Hello ${escapeHtml(request.name)},</p>` +
            `<p>We received your quote request (<strong>${escapeHtml(label)}</strong>).</p>` +
            `<p>Your request number: <strong>${request.quoteNumber}</strong>. Our team will contact you shortly.</p>` +
            (company.phone
              ? `<p>Need help? Call us on ${escapeHtml(company.phone)}.</p>`
              : "") +
            `<p>${escapeHtml(company.name)}</p>`,
      }),
    );
  }

  if (company.email) {
    const link = `${FRONTEND_URL}/dashboard/quotes?id=${request.id}`;
    const route =
      [request.origin, request.destination].filter(Boolean).join(" → ") || "—";

    mails.push(
      sendEmail({
        to: company.email,
        subject: `Nouvelle demande de cotation ${request.quoteNumber} : ${serviceLabel(service, "FR")}`,
        text:
          `${request.name}${request.companyName ? ` (${request.companyName})` : ""} · ${request.phone}` +
          `${request.email ? ` · ${request.email}` : ""}\nService : ${serviceLabel(service, "FR")}\n` +
          `Itinéraire : ${route}\nPoids : ${request.weightKg ?? "—"} kg\n\n${request.details ?? ""}\n\nOuvrir : ${link}`,
        html:
          `<p><strong>${escapeHtml(request.name)}</strong>` +
          (request.companyName ? ` (${escapeHtml(request.companyName)})` : "") +
          ` a demandé une cotation.</p>` +
          `<p>${escapeHtml(request.phone)}${request.email ? ` · ${escapeHtml(request.email)}` : ""}<br>` +
          `Service : ${escapeHtml(serviceLabel(service, "FR"))}<br>` +
          `Itinéraire : ${escapeHtml(route)}<br>` +
          `Poids : ${request.weightKg ?? "—"} kg</p>` +
          (request.details ? `<p>${escapeHtml(request.details)}</p>` : "") +
          `<p><a href="${link}">Ouvrir la demande</a></p>`,
      }),
    );
  }

  await sendBestEffort(mails);

  return { ...done, quoteNumber: request.quoteNumber };
};

// ===============================
// STAFF: list
// ===============================

const getAll = async (
  params: {
    searchTerm?: string;
    status?: string;
    service?: string;
    assignedToId?: string;
    mine?: string;
    open?: string;
    fromDate?: string;
    toDate?: string;
  },
  options: IPaginationOptions,
  actor: Actor,
) => {
  const { limit, page, skip, sortBy, sortOrder } =
    paginationHelper.calculatePagination(options);

  const from = dateOrNull(params.fromDate);
  const to = dateOrNull(params.toDate);
  if (to) to.setHours(23, 59, 59, 999);

  const where: Prisma.QuoteRequestWhereInput = {
    ...(params.searchTerm && {
      OR: QUOTE_SEARCHABLE_FIELDS.map((field) => ({
        [field]: { contains: params.searchTerm, mode: "insensitive" },
      })) as Prisma.QuoteRequestWhereInput[],
    }),
    ...(params.status && { status: params.status as QuoteStatus }),
    ...(params.service && { service: params.service as QuoteService }),
    ...(params.assignedToId && {
      assignedToId: params.assignedToId === "none" ? null : params.assignedToId,
    }),
    ...(params.mine === "true" && { assignedToId: actor.id }),
    ...(params.open === "true" && {
      status: { in: OPEN_STATUSES as QuoteStatus[] },
    }),
    ...(params.open === "false" && {
      status: { in: CLOSED_STATUSES as QuoteStatus[] },
    }),
    ...((from || to) && {
      createdAt: { ...(from && { gte: from }), ...(to && { lte: to }) },
    }),
  };

  const orderBy =
    sortBy && sortOrder && QUOTE_SORTABLE_FIELDS.includes(sortBy)
      ? { [sortBy]: sortOrder }
      : { createdAt: "desc" as const };

  const [data, total] = await Promise.all([
    prisma.quoteRequest.findMany({
      where,
      skip,
      take: limit,
      orderBy,
      include: listInclude,
    }),
    prisma.quoteRequest.count({ where }),
  ]);

  return { meta: { page, limit, total }, data };
};

// ===============================
// STAFF: numbers for the top of the page / overview
// ===============================

const getStats = async () => {
  const weekAgo = new Date(Date.now() - 7 * DAY_MS);
  const monthAgo = new Date(Date.now() - 30 * DAY_MS);

  const [byStatus, byService, newThisWeek, last30, wonLast30, unassigned] =
    await Promise.all([
      prisma.quoteRequest.groupBy({ by: ["status"], _count: { _all: true } }),
      prisma.quoteRequest.groupBy({
        by: ["service"],
        where: { createdAt: { gte: monthAgo } },
        _count: { _all: true },
      }),
      prisma.quoteRequest.count({ where: { createdAt: { gte: weekAgo } } }),
      prisma.quoteRequest.count({
        where: {
          createdAt: { gte: monthAgo },
          status: { not: QuoteStatus.SPAM },
        },
      }),
      prisma.quoteRequest.count({
        where: { createdAt: { gte: monthAgo }, status: QuoteStatus.WON },
      }),
      prisma.quoteRequest.count({
        where: {
          assignedToId: null,
          status: { in: OPEN_STATUSES as QuoteStatus[] },
        },
      }),
    ]);

  const status: Record<string, number> = {};
  for (const row of byStatus) status[row.status] = row._count._all;

  const service: Record<string, number> = {};
  for (const row of byService) service[row.service] = row._count._all;

  const open = OPEN_STATUSES.reduce((sum, key) => sum + (status[key] ?? 0), 0);

  return {
    total: Object.values(status).reduce((sum, value) => sum + value, 0),
    open,
    newCount: status.NEW ?? 0,
    unassigned,
    newThisWeek,
    last30Days: last30,
    wonLast30Days: wonLast30,
    conversionRate: last30 ? Math.round((wonLast30 / last30) * 1000) / 10 : 0,
    byStatus: status,
    byService: service,
  };
};

// ===============================
// STAFF: one request (+ customers that may be the same person)
// ===============================

const getById = async (id: string) => {
  const request = await prisma.quoteRequest.findUnique({
    where: { id },
    include: listInclude,
  });

  if (!request)
    throw new ApiError(httpStatus.NOT_FOUND, QuoteRequestMessages.NOT_FOUND);

  const matchingCustomers = request.customerId
    ? []
    : await findMatchingCustomers(request.email, request.phone);

  return { ...request, matchingCustomers };
};

// ===============================
// STAFF: follow up (status, price, notes, assignee, corrections)
// ===============================

const update = async (
  id: string,
  payload: TUpdateQuoteRequestPayload,
  actor: Actor,
) => {
  const old = await prisma.quoteRequest.findUnique({ where: { id } });

  if (!old)
    throw new ApiError(httpStatus.NOT_FOUND, QuoteRequestMessages.NOT_FOUND);

  if (payload.assignedToId) {
    const assignee = await prisma.user.findUnique({
      where: { id: payload.assignedToId },
      select: { isActive: true, role: true },
    });

    if (!assignee || !assignee.isActive || !STAFF.includes(assignee.role)) {
      throw new ApiError(
        httpStatus.BAD_REQUEST,
        QuoteRequestMessages.ASSIGNEE_INVALID,
      );
    }
  }

  const data: Prisma.QuoteRequestUncheckedUpdateInput = {};

  const copy = [
    "status",
    "assignedToId",
    "quotedAmount",
    "currency",
    "internalNotes",
    "lostReason",
    "name",
    "companyName",
    "email",
    "service",
    "origin",
    "destination",
    "weightKg",
    "volumeM3",
    "goodsDescription",
    "details",
  ] as const;

  for (const key of copy) {
    if (payload[key] !== undefined)
      (data as Record<string, unknown>)[key] = payload[key];
  }

  if (payload.phone !== undefined) data.phone = normalizePhone(payload.phone);
  if (payload.packageCount !== undefined) {
    data.packageCount =
      payload.packageCount === null ? null : Math.round(payload.packageCount);
  }

  // dates that follow the status
  if (payload.status && payload.status !== old.status) {
    const closed = (CLOSED_STATUSES as string[]).includes(payload.status);

    if (payload.status !== "NEW" && !old.contactedAt)
      data.contactedAt = new Date();
    data.closedAt = closed ? new Date() : null;
    if (payload.status !== "LOST" && payload.lostReason === undefined)
      data.lostReason = null;
  }

  // first person to work on it takes it, if nobody was chosen
  if (
    !old.assignedToId &&
    payload.assignedToId === undefined &&
    payload.status &&
    payload.status !== "NEW"
  ) {
    data.assignedToId = actor.id;
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.quoteRequest.update({
      where: { id },
      data,
      include: listInclude,
    });

    const changed: Record<string, unknown> = {};
    const before: Record<string, unknown> = {};

    for (const key of Object.keys(data)) {
      const oldValue = (old as Record<string, unknown>)[key];
      const newValue = (updated as Record<string, unknown>)[key];

      if (String(oldValue ?? "") !== String(newValue ?? "")) {
        before[key] = oldValue ?? null;
        changed[key] = newValue ?? null;
      }
    }

    if (Object.keys(changed).length) {
      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: "UPDATE",
          entity: "QuoteRequest",
          entityId: id,
          oldData: before as Prisma.InputJsonValue,
          newData: changed as Prisma.InputJsonValue,
        },
      });
    }

    return updated;
  });
};

// ===============================
// STAFF: turn the request into a customer (or link an existing one)
// ===============================

const convertToCustomer = async (
  id: string,
  payload: { customerId?: string } | undefined,
  actor: Actor,
) => {
  const request = await prisma.quoteRequest.findUnique({ where: { id } });

  if (!request)
    throw new ApiError(httpStatus.NOT_FOUND, QuoteRequestMessages.NOT_FOUND);
  if (request.customerId)
    throw new ApiError(
      httpStatus.CONFLICT,
      QuoteRequestMessages.ALREADY_CUSTOMER,
    );

  return prisma.$transaction(async (tx) => {
    let customer;
    let created = false;

    if (payload?.customerId) {
      customer = await tx.customer.findUnique({
        where: { id: payload.customerId },
        select: { id: true, customerNumber: true, name: true },
      });

      if (!customer)
        throw new ApiError(
          httpStatus.NOT_FOUND,
          QuoteRequestMessages.CUSTOMER_NOT_FOUND,
        );
    } else {
      const customerNumber = await nextCustomerNumber(tx);

      customer = await tx.customer.create({
        data: {
          customerNumber,
          name: request.name,
          companyName: request.companyName,
          phone: request.phone,
          email: request.email,
          city: request.origin,
          notes: `Créé depuis la demande de cotation ${request.quoteNumber}`,
        },
        select: { id: true, customerNumber: true, name: true },
      });

      created = true;

      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: "CREATE",
          entity: "Customer",
          entityId: customer.id,
          newData: {
            customerNumber: customer.customerNumber,
            name: customer.name,
            fromQuote: request.quoteNumber,
          },
        },
      });
    }

    const updated = await tx.quoteRequest.update({
      where: { id },
      data: {
        customerId: customer.id,
        ...(request.assignedToId ? {} : { assignedToId: actor.id }),
        ...(request.status === QuoteStatus.NEW && {
          status: QuoteStatus.CONTACTED,
          contactedAt: new Date(),
        }),
      },
      include: listInclude,
    });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "UPDATE",
        entity: "QuoteRequest",
        entityId: id,
        oldData: { customerId: null },
        newData: {
          customerId: customer.id,
          customerNumber: customer.customerNumber,
        },
      },
    });

    return { created, customer, quoteRequest: updated };
  });
};

// ===============================
// MANAGERS: delete (spam, test entries)
// ===============================

const remove = async (id: string, actor: Actor) => {
  const request = await prisma.quoteRequest.findUnique({ where: { id } });

  if (!request)
    throw new ApiError(httpStatus.NOT_FOUND, QuoteRequestMessages.NOT_FOUND);

  return prisma.$transaction(async (tx) => {
    await tx.quoteRequest.delete({ where: { id } });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "DELETE",
        entity: "QuoteRequest",
        entityId: id,
        oldData: {
          quoteNumber: request.quoteNumber,
          name: request.name,
          phone: request.phone,
          status: request.status,
        },
      },
    });

    return { id };
  });
};

export const QuoteRequestServices = {
  create,
  getAll,
  getStats,
  getById,
  update,
  convertToCustomer,
  remove,
};
