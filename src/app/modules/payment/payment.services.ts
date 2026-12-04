import {
  InvoiceStatus,
  PaymentMethod,
  PaymentStatus,
  PaymentType,
  Prisma,
} from "@prisma/client";
import httpStatus from "http-status";
import { paginationHelper } from "../../../helpers/paginationHelper";
import prisma from "../../../shared/prisma";
import ApiError from "../../errors/ApiErrors";
import { IPaginationOptions } from "../../interfaces/pagination";
import { UNPAID_INVOICE_STATUSES } from "../invoice/invoice.constant";
import { Actor, getActorScope } from "../shipment/shipment.helpers";
import {
  PAYMENT_NULLABLE_FIELDS,
  PAYMENT_SEQUENCE_KEY,
  PAYMENT_SORTABLE_FIELDS,
  PAYMENT_UPDATABLE_FIELDS,
  PaymentMessages,
} from "./payment.constant";
import {
  TCreatePaymentPayload,
  TReversePaymentPayload,
  TUpdatePaymentPayload,
} from "./payment.validation";

// ===============================
// SHARED SELECTS
// ===============================

const listInclude = {
  invoice: {
    select: {
      id: true,
      invoiceNumber: true,
      status: true,
      total: true,
      paidAmount: true,
      currency: true,
      customer: { select: { id: true, name: true } },
    },
  },
  shipment: { select: { id: true, trackingNumber: true } },
  receivedBy: { select: { id: true, name: true } },
} satisfies Prisma.PaymentInclude;

// ===============================
// SMALL HELPERS
// ===============================

const toNullable = (value?: string | null) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

// PAY-000001 (prefix comes from CompanySetting.paymentPrefix, default PAY)
const generatePaymentNumber = async (tx: Prisma.TransactionClient) => {
  const sequence = await tx.sequence.upsert({
    where: { key: PAYMENT_SEQUENCE_KEY },
    update: { lastValue: { increment: 1 } },
    create: { key: PAYMENT_SEQUENCE_KEY, lastValue: 1 },
  });

  const setting = await tx.companySetting.findUnique({
    where: { id: "default" },
    select: { paymentPrefix: true },
  });

  return `${setting?.paymentPrefix || "PAY"}-${String(sequence.lastValue).padStart(6, "0")}`;
};

// Two cashiers paying the same invoice at once must not overpay it: lock the row
const lockInvoice = async (tx: Prisma.TransactionClient, invoiceId: string) => {
  await tx.$queryRaw`SELECT "id" FROM "Invoice" WHERE "id" = ${invoiceId} FOR UPDATE`;
};

const findAccessiblePayment = async (
  tx: Prisma.TransactionClient,
  id: string,
  actor: Actor,
) => {
  const scope = await getActorScope(actor);

  const payment = await tx.payment.findFirst({
    where: { AND: [{ id }, { shipment: scope }] },
  });

  if (!payment) {
    throw new ApiError(httpStatus.NOT_FOUND, PaymentMessages.NOT_FOUND);
  }

  return payment;
};

// ===============================
// CREATE (record a payment)
// invoice -> PAID when fully paid, otherwise PARTIALLY_PAID
// ===============================

const createPayment = async (payload: TCreatePaymentPayload, actor: Actor) => {
  // same key twice (double click / retry) returns the first payment
  if (payload.idempotencyKey) {
    const existing = await prisma.payment.findUnique({
      where: { idempotencyKey: payload.idempotencyKey },
      include: listInclude,
    });

    if (existing) return existing;
  }

  const paymentDate = payload.paymentDate ? new Date(payload.paymentDate) : new Date();

  if (paymentDate.getTime() > Date.now() + 5 * 60 * 1000) {
    throw new ApiError(httpStatus.BAD_REQUEST, PaymentMessages.FUTURE_DATE);
  }

  const scope = await getActorScope(actor);

  return prisma.$transaction(async (tx) => {
    const visible = await tx.invoice.findFirst({
      where: { AND: [{ id: payload.invoiceId }, { shipment: scope }] },
      select: { id: true },
    });

    if (!visible) {
      throw new ApiError(httpStatus.NOT_FOUND, PaymentMessages.INVOICE_NOT_FOUND);
    }

    await lockInvoice(tx, visible.id);

    // read after the lock so the balance is current
    const invoice = await tx.invoice.findUniqueOrThrow({ where: { id: visible.id } });

    if (!UNPAID_INVOICE_STATUSES.includes(invoice.status)) {
      throw new ApiError(httpStatus.BAD_REQUEST, PaymentMessages.INVOICE_NOT_PAYABLE);
    }

    const amount = new Prisma.Decimal(payload.amount).toDecimalPlaces(2);
    const balance = invoice.total.minus(invoice.paidAmount);

    if (amount.gt(balance)) {
      throw new ApiError(
        httpStatus.BAD_REQUEST,
        `${PaymentMessages.OVERPAY} (balance: ${balance.toFixed(2)})`,
      );
    }

    const payment = await tx.payment.create({
      data: {
        idempotencyKey: payload.idempotencyKey ?? null,
        paymentNumber: await generatePaymentNumber(tx),
        invoiceId: invoice.id,
        shipmentId: invoice.shipmentId,
        type: PaymentType.PAYMENT,
        method: payload.method,
        status: PaymentStatus.COMPLETED,
        amount,
        paymentDate,
        reference: toNullable(payload.reference),
        notes: toNullable(payload.notes),
        receivedById: actor.id,
      },
    });

    const paidAmount = invoice.paidAmount.plus(amount);

    await tx.invoice.update({
      where: { id: invoice.id },
      data: {
        paidAmount,
        status: paidAmount.gte(invoice.total) ? InvoiceStatus.PAID : InvoiceStatus.PARTIALLY_PAID,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "CREATE",
        entity: "Payment",
        entityId: payment.id,
        newData: {
          paymentNumber: payment.paymentNumber,
          invoiceId: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
          method: payment.method,
          amount: amount.toString(),
        },
      },
    });

    return tx.payment.findUniqueOrThrow({ where: { id: payment.id }, include: listInclude });
  });
};

// ===============================
// GET ALL (pagination pattern)
// ===============================

const getAllPayments = async (
  params: {
    searchTerm?: string;
    invoiceId?: string;
    shipmentId?: string;
    method?: PaymentMethod;
    status?: PaymentStatus;
    from?: string;
    to?: string;
  },
  options: IPaginationOptions,
  actor: Actor,
) => {
  const { limit, page, skip, sortBy, sortOrder } =
    paginationHelper.calculatePagination(options);

  const { searchTerm, invoiceId, shipmentId, method, status, from, to } = params;

  const scope = await getActorScope(actor);

  const conditions: Prisma.PaymentWhereInput[] = [{ shipment: scope }];

  if (searchTerm) {
    const contains = { contains: searchTerm, mode: "insensitive" as const };

    conditions.push({
      OR: [
        { paymentNumber: contains },
        { reference: contains },
        { invoice: { invoiceNumber: contains } },
        { shipment: { trackingNumber: contains } },
        { invoice: { customer: { name: contains } } },
      ],
    });
  }

  conditions.push({
    ...(invoiceId && { invoiceId }),
    ...(shipmentId && { shipmentId }),
    ...(method && { method }),
    ...(status && { status }),
    ...((from || to) && {
      paymentDate: {
        ...(from && { gte: new Date(from) }),
        ...(to && { lte: new Date(to) }),
      },
    }),
  });

  const where: Prisma.PaymentWhereInput = { AND: conditions };

  const orderBy =
    sortBy && sortOrder && PAYMENT_SORTABLE_FIELDS.includes(sortBy)
      ? { [sortBy]: sortOrder }
      : { paymentDate: "desc" as const };

  const [data, total, sum] = await Promise.all([
    prisma.payment.findMany({ where, skip, take: limit, orderBy, include: listInclude }),
    prisma.payment.count({ where }),
    // money actually received: reversed payments are not counted
    prisma.payment.aggregate({
      where: { AND: [where, { status: PaymentStatus.COMPLETED }] },
      _sum: { amount: true },
    }),
  ]);

  return {
    meta: { page, limit, total },
    totalReceived: sum._sum.amount ?? new Prisma.Decimal(0),
    data,
  };
};

// ===============================
// GET BY ID
// ===============================

const getPaymentById = async (id: string, actor: Actor) => {
  const scope = await getActorScope(actor);

  const payment = await prisma.payment.findFirst({
    where: { AND: [{ id }, { shipment: scope }] },
    include: listInclude,
  });

  if (!payment) {
    throw new ApiError(httpStatus.NOT_FOUND, PaymentMessages.NOT_FOUND);
  }

  return payment;
};

// ===============================
// UPDATE (reference and notes only)
// ===============================

const updatePayment = async (id: string, payload: TUpdatePaymentPayload, actor: Actor) => {
  return prisma.$transaction(async (tx) => {
    const old = await findAccessiblePayment(tx, id, actor);

    const data: Record<string, unknown> = {};

    for (const key of PAYMENT_UPDATABLE_FIELDS) {
      const value = (payload as Record<string, unknown>)[key];
      if (value === undefined) continue;

      data[key] =
        typeof value === "string" && PAYMENT_NULLABLE_FIELDS.includes(key)
          ? toNullable(value)
          : value;
    }

    const updated = await tx.payment.update({
      where: { id },
      data: data as Prisma.PaymentUncheckedUpdateInput,
      include: listInclude,
    });

    // Audit only the fields that were sent
    const oldData: Record<string, unknown> = {};
    for (const key of Object.keys(data)) {
      oldData[key] = (old as Record<string, unknown>)[key];
    }

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "UPDATE",
        entity: "Payment",
        entityId: id,
        oldData: oldData as Prisma.InputJsonValue,
        newData: data as Prisma.InputJsonValue,
      },
    });

    return updated;
  });
};

// ===============================
// REVERSE (recorded by mistake). Payments are never deleted:
// the payment is marked REVERSED and the invoice balance is restored.
// ===============================

const reversePayment = async (id: string, payload: TReversePaymentPayload, actor: Actor) => {
  return prisma.$transaction(async (tx) => {
    const old = await findAccessiblePayment(tx, id, actor);

    await lockInvoice(tx, old.invoiceId);

    // read after the lock
    const payment = await tx.payment.findUniqueOrThrow({ where: { id } });

    if (payment.status !== PaymentStatus.COMPLETED || payment.type !== PaymentType.PAYMENT) {
      throw new ApiError(httpStatus.BAD_REQUEST, PaymentMessages.ONLY_COMPLETED_REVERSE);
    }

    const invoice = await tx.invoice.findUniqueOrThrow({ where: { id: payment.invoiceId } });

    const reason = payload.reason.trim();
    const paidAmount = invoice.paidAmount.minus(payment.amount);

    await tx.payment.update({
      where: { id },
      data: {
        status: PaymentStatus.REVERSED,
        notes: [payment.notes, `Reversed: ${reason}`].filter(Boolean).join(" | "),
      },
    });

    await tx.invoice.update({
      where: { id: invoice.id },
      data: {
        paidAmount: paidAmount.lt(0) ? new Prisma.Decimal(0) : paidAmount,
        status: paidAmount.gt(0) ? InvoiceStatus.PARTIALLY_PAID : InvoiceStatus.ISSUED,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "REVERSE",
        entity: "Payment",
        entityId: id,
        oldData: { status: payment.status, amount: payment.amount.toString() },
        newData: { status: PaymentStatus.REVERSED, invoiceId: invoice.id },
        reason,
      },
    });

    return tx.payment.findUniqueOrThrow({ where: { id }, include: listInclude });
  });
};

export const PaymentServices = {
  createPayment,
  getAllPayments,
  getPaymentById,
  updatePayment,
  reversePayment,
};
