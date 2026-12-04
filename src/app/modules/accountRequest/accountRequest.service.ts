import { AccountRequestStatus, Prisma, UserRole } from "@prisma/client";
import httpStatus from "http-status";
import { paginationHelper } from "../../../helpers/paginationHelper";
import { escapeHtml, sendEmail } from "../../../helpers/sendEmail";
import { verifyTurnstile } from "../../../helpers/verifyTurnstile";
import prisma from "../../../shared/prisma";
import ApiError from "../../errors/ApiErrors";
import { IPaginationOptions } from "../../interfaces/pagination";
import { AuthServices } from "../Auth/auth.service";
import {
  AccountRequestMessages,
  CUSTOMER_SEQUENCE_KEY,
  MAX_REQUESTS_PER_IP_PER_DAY,
} from "./accountRequest.constant";

type Actor = { id: string; role: UserRole };

const FRONTEND_URL = (
  process.env.FRONTEND_URL || "http://localhost:3000"
).replace(/\/$/, "");
const DAY_MS = 24 * 60 * 60 * 1000;

// "+237 696 65 81 57" -> "+237696658157" (international numbers, any country)
const formatPhone = (value: string) => {
  const trimmed = value.trim();
  return `${trimmed.startsWith("+") ? "+" : ""}${trimmed.replace(/\D/g, "")}`;
};

const companyInfo = async () => {
  const setting = await prisma.companySetting.findUnique({
    where: { id: "default" },
    select: { companyName: true, email: true },
  });

  return {
    name: setting?.companyName || "Our company",
    email: setting?.email || null,
  };
};

// ---------------------------------------------------------------------
// Customer number
// IMPORTANT: this must hand out numbers the same way as the customer module.
// Best: delete this function and import the customer module's own generator here.
// Otherwise make sure CUSTOMER_SEQUENCE_KEY is the key that module uses.
// ---------------------------------------------------------------------
const nextCustomerNumber = async (tx: Prisma.TransactionClient) => {
  const setting = await tx.companySetting.findUnique({
    where: { id: "default" },
    select: { customerPrefix: true },
  });

  const prefix = setting?.customerPrefix || "CUS";

  // skip numbers that are already taken, so a mismatch can never break an approval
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

// Active customers that look like the applicant (same email, or same phone digits)
const findMatchingCustomers = async (email: string, phone: string) => {
  const digits = phone.replace(/\D/g, "");

  return prisma.customer.findMany({
    where: {
      isActive: true,
      OR: [
        { email: { equals: email, mode: "insensitive" } },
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
      userId: true,
      _count: { select: { sentShipments: true, receivedShipments: true } },
    },
    take: 10,
  });
};

// ===============================
// PUBLIC: submit a request
// ===============================

type CreatePayload = {
  businessName: string;
  contactName: string;
  email: string;
  phone: string;
  street: string;
  city: string;
  state?: string;
  zip?: string;
  country?: string;
  monthlyVolume?: string;
  notes?: string;
  turnstileToken?: string;
};

const create = async (payload: CreatePayload, ip?: string) => {
  await verifyTurnstile(payload.turnstileToken, ip);

  const email = payload.email.trim().toLowerCase();
  const done = { message: AccountRequestMessages.SUBMITTED };

  // same email already waiting: nothing new to do
  const pending = await prisma.accountRequest.findFirst({
    where: { email, status: AccountRequestStatus.PENDING },
    select: { id: true },
  });
  if (pending) return done;

  // simple flood guard (put a real rate limiter on the route too)
  if (ip) {
    const recent = await prisma.accountRequest.count({
      where: {
        ipAddress: ip,
        createdAt: { gte: new Date(Date.now() - DAY_MS) },
      },
    });
    if (recent >= MAX_REQUESTS_PER_IP_PER_DAY) return done;
  }

  const request = await prisma.accountRequest.create({
    data: {
      businessName: payload.businessName.trim(),
      contactName: payload.contactName.trim(),
      email,
      phone: formatPhone(payload.phone),
      street: payload.street.trim(),
      city: payload.city.trim(),
      state: [payload.state?.trim(), payload.country?.trim()]
        .filter(Boolean)
        .join(", "),
      zip: payload.zip?.trim() || "",
      monthlyVolume: payload.monthlyVolume || null,
      notes: payload.notes?.trim() || null,
      ipAddress: ip || null,
    },
  });

  // emails are best effort: the request is saved either way
  const company = await companyInfo();

  const mails: Promise<unknown>[] = [
    sendEmail({
      to: request.email,
      subject: `We received your ${company.name} account request`,
      text:
        `Hi ${request.contactName},\n\nThanks for your interest in ${company.name}. ` +
        `We will review your request for ${request.businessName} within 1 business day. ` +
        `Once approved, you will get an email to set your password.\n\n${company.name}`,
      html:
        `<p>Hi ${escapeHtml(request.contactName)},</p>` +
        `<p>Thanks for your interest in ${escapeHtml(company.name)}. We will review your request for ` +
        `<strong>${escapeHtml(request.businessName)}</strong> within 1 business day.</p>` +
        `<p>Once approved, you will get an email to set your password.</p>`,
    }),
  ];

  if (company.email) {
    const link = `${FRONTEND_URL}/dashboard/account-requests?id=${request.id}`;

    mails.push(
      sendEmail({
        to: company.email,
        subject: `New business account request: ${request.businessName}`,
        text:
          `${request.businessName} (${request.contactName}, ${request.email}, ${request.phone}) ` +
          `asked for an account.\nMonthly shipments: ${request.monthlyVolume || "not given"}\n\nReview: ${link}`,
        html:
          `<p><strong>${escapeHtml(request.businessName)}</strong> asked for a business account.</p>` +
          `<p>${escapeHtml(request.contactName)} · ${escapeHtml(request.email)} · ${escapeHtml(request.phone)}<br>` +
          `${escapeHtml([request.city, request.state, request.zip].filter(Boolean).join(", "))}<br>` +
          `Monthly shipments: ${escapeHtml(request.monthlyVolume || "not given")}</p>` +
          `<p><a href="${link}">Review the request</a></p>`,
      }),
    );
  }

  const results = await Promise.allSettled(mails);
  for (const result of results) {
    if (result.status === "rejected")
      console.error("[accountRequest] email failed", result.reason);
  }

  return done;
};

// ===============================
// STAFF: list / view
// ===============================

const getAll = async (
  params: { status?: string; searchTerm?: string },
  options: IPaginationOptions,
) => {
  const { page, limit, skip } = paginationHelper.calculatePagination(options);
  const status =
    (params.status as AccountRequestStatus) || AccountRequestStatus.PENDING;
  const term = params.searchTerm?.trim();

  const search: Prisma.AccountRequestWhereInput = term
    ? {
        OR: [
          { businessName: { contains: term, mode: "insensitive" } },
          { contactName: { contains: term, mode: "insensitive" } },
          { email: { contains: term, mode: "insensitive" } },
          { phone: { contains: term } },
          { city: { contains: term, mode: "insensitive" } },
        ],
      }
    : {};

  const where: Prisma.AccountRequestWhereInput = { AND: [{ status }, search] };

  const [data, total, counts] = await Promise.all([
    prisma.accountRequest.findMany({
      where,
      skip,
      take: limit,
      // pending: oldest first (first come, first served); reviewed: newest first
      orderBy: {
        createdAt: status === AccountRequestStatus.PENDING ? "asc" : "desc",
      },
      include: {
        customer: { select: { id: true, customerNumber: true, name: true } },
        reviewedBy: { select: { id: true, name: true } },
      },
    }),
    prisma.accountRequest.count({ where }),
    prisma.accountRequest.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);

  const countOf = (value: AccountRequestStatus) =>
    counts.find((item) => item.status === value)?._count._all ?? 0;

  return {
    meta: {
      page,
      limit,
      total,
      counts: {
        PENDING: countOf(AccountRequestStatus.PENDING),
        APPROVED: countOf(AccountRequestStatus.APPROVED),
        REJECTED: countOf(AccountRequestStatus.REJECTED),
      },
    },
    data,
  };
};

const getById = async (id: string) => {
  const request = await prisma.accountRequest.findUnique({
    where: { id },
    include: {
      customer: {
        select: {
          id: true,
          customerNumber: true,
          name: true,
          companyName: true,
        },
      },
      reviewedBy: { select: { id: true, name: true } },
    },
  });

  if (!request)
    throw new ApiError(httpStatus.NOT_FOUND, AccountRequestMessages.NOT_FOUND);

  // only useful while it is still waiting
  const matchingCustomers =
    request.status === AccountRequestStatus.PENDING
      ? await findMatchingCustomers(request.email, request.phone)
      : [];

  return { ...request, matchingCustomers };
};

// ===============================
// STAFF: approve
// Links the request to an existing customer (chosen, or the one with the same email)
// or creates a new one, then emails the portal invite.
// ===============================

const approve = async (
  id: string,
  actor: Actor,
  body?: { customerId?: string },
) => {
  const request = await prisma.accountRequest.findUnique({ where: { id } });

  if (!request)
    throw new ApiError(httpStatus.NOT_FOUND, AccountRequestMessages.NOT_FOUND);
  if (request.status !== AccountRequestStatus.PENDING) {
    throw new ApiError(httpStatus.CONFLICT, AccountRequestMessages.NOT_PENDING);
  }

  // which existing customer, if any
  let linkId: string | null = null;

  if (body?.customerId) {
    const chosen = await prisma.customer.findUnique({
      where: { id: body.customerId },
      select: { id: true, isActive: true, email: true },
    });

    if (!chosen) throw new ApiError(httpStatus.NOT_FOUND, "Customer not found");
    if (!chosen.isActive)
      throw new ApiError(httpStatus.BAD_REQUEST, "This customer is inactive");

    if (chosen.email && chosen.email.trim().toLowerCase() !== request.email) {
      throw new ApiError(
        httpStatus.BAD_REQUEST,
        AccountRequestMessages.CUSTOMER_EMAIL_DIFFERS,
      );
    }

    linkId = chosen.id;
  } else {
    const sameEmail = await prisma.customer.findMany({
      where: {
        isActive: true,
        email: { equals: request.email, mode: "insensitive" },
      },
      select: { id: true },
      take: 2,
    });

    if (sameEmail.length > 1) {
      throw new ApiError(
        httpStatus.CONFLICT,
        AccountRequestMessages.SEVERAL_CUSTOMERS,
      );
    }

    linkId = sameEmail[0]?.id ?? null;
  }

  const address = [request.street, request.city, request.state, request.zip]
    .filter(Boolean)
    .join(", ");

  const customer = await prisma.$transaction(async (tx) => {
    // stop two staff approving the same request at once
    const claimed = await tx.accountRequest.updateMany({
      where: { id, status: AccountRequestStatus.PENDING },
      data: {
        status: AccountRequestStatus.APPROVED,
        reviewedById: actor.id,
        reviewedAt: new Date(),
      },
    });

    if (claimed.count === 0)
      throw new ApiError(
        httpStatus.CONFLICT,
        AccountRequestMessages.NOT_PENDING,
      );

    const result = linkId
      ? await tx.customer.update({
          where: { id: linkId },
          data: { email: request.email, isFrequent: true },
          select: { id: true, customerNumber: true, name: true },
        })
      : await tx.customer.create({
          data: {
            customerNumber: await nextCustomerNumber(tx),
            name: request.contactName,
            companyName: request.businessName,
            email: request.email,
            phone: request.phone,
            country: "United States",
            city: request.city,
            address,
            isFrequent: true,
            notes: request.notes
              ? `From account request: ${request.notes}`
              : "From account request",
          },
          select: { id: true, customerNumber: true, name: true },
        });

    await tx.accountRequest.update({
      where: { id },
      data: { customerId: result.id },
    });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "APPROVE",
        entity: "AccountRequest",
        entityId: id,
        newData: { customerId: result.id, linkedExisting: Boolean(linkId) },
      },
    });

    return result;
  });

  // the approval stands even if the invite cannot be sent; staff can resend it from the customer
  let invite: { status: string; email: string } | null = null;
  let inviteError: string | null = null;

  try {
    const sent = await AuthServices.inviteCustomer(customer.id, actor.id);
    invite = { status: sent.status, email: sent.email };
  } catch (error) {
    inviteError =
      (error as Error).message || "The invite email could not be sent";
  }

  return { customer, linkedExisting: Boolean(linkId), invite, inviteError };
};

// ===============================
// STAFF: reject
// ===============================

const reject = async (
  id: string,
  actor: Actor,
  body: { reason?: string; notify?: boolean },
) => {
  const request = await prisma.accountRequest.findUnique({ where: { id } });

  if (!request)
    throw new ApiError(httpStatus.NOT_FOUND, AccountRequestMessages.NOT_FOUND);

  const updated = await prisma.$transaction(async (tx) => {
    const claimed = await tx.accountRequest.updateMany({
      where: { id, status: AccountRequestStatus.PENDING },
      data: {
        status: AccountRequestStatus.REJECTED,
        rejectReason: body.reason?.trim() || null,
        reviewedById: actor.id,
        reviewedAt: new Date(),
      },
    });

    if (claimed.count === 0)
      throw new ApiError(
        httpStatus.CONFLICT,
        AccountRequestMessages.NOT_PENDING,
      );

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "REJECT",
        entity: "AccountRequest",
        entityId: id,
        reason: body.reason?.trim() || null,
      },
    });

    return tx.accountRequest.findUnique({ where: { id } });
  });

  // the reason is internal; the applicant only gets a polite note
  if (body.notify) {
    const company = await companyInfo();

    try {
      await sendEmail({
        to: request.email,
        subject: `Your ${company.name} account request`,
        text:
          `Hi ${request.contactName},\n\nThank you for your interest in ${company.name}. ` +
          `We are not able to open a business account for ${request.businessName} at this time.` +
          (company.email ? `\n\nQuestions? Reply to ${company.email}.` : "") +
          `\n\n${company.name}`,
        html:
          `<p>Hi ${escapeHtml(request.contactName)},</p>` +
          `<p>Thank you for your interest in ${escapeHtml(company.name)}. We are not able to open a business ` +
          `account for <strong>${escapeHtml(request.businessName)}</strong> at this time.</p>` +
          (company.email
            ? `<p>Questions? Write to ${escapeHtml(company.email)}.</p>`
            : ""),
      });
    } catch (error) {
      console.error("[accountRequest] reject email failed", error);
    }
  }

  return updated;
};

export const AccountRequestServices = {
  create,
  getAll,
  getById,
  approve,
  reject,
};
