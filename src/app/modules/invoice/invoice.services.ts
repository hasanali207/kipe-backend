import { ChargeType, InvoiceStatus, Prisma, ShipmentRecordStatus } from "@prisma/client";
import httpStatus from "http-status";
import { paginationHelper } from "../../../helpers/paginationHelper";
import prisma from "../../../shared/prisma";
import ApiError from "../../errors/ApiErrors";
import { IPaginationOptions } from "../../interfaces/pagination";
import { Actor, getActorScope } from "../shipment/shipment.helpers";
import {
  INVOICE_NULLABLE_FIELDS,
  INVOICE_SEQUENCE_KEY,
  INVOICE_SORTABLE_FIELDS,
  InvoiceMessages,
  UNPAID_INVOICE_STATUSES,
} from "./invoice.constant";
import {
  TCancelInvoicePayload,
  TCreateInvoicePayload,
  TUpdateInvoicePayload,
} from "./invoice.validation";

// ===============================
// SHARED SELECTS
// ===============================

const shipmentRef = {
  select: { id: true, trackingNumber: true, status: true, recordStatus: true, currency: true },
};

const customerRef = {
  select: { id: true, customerNumber: true, name: true, phone: true, email: true, address: true },
};

const listInclude = {
  shipment: shipmentRef,
  customer: customerRef,
} satisfies Prisma.InvoiceInclude;

const detailInclude = {
  shipment: shipmentRef,
  customer: customerRef,
  createdBy: { select: { id: true, name: true } },
  items: { orderBy: { id: "asc" as const } },
  payments: {
    orderBy: { paymentDate: "desc" as const },
    include: { receivedBy: { select: { id: true, name: true } } },
  },
} satisfies Prisma.InvoiceInclude;

// ===============================
// SMALL HELPERS
// ===============================

const toNullable = (value?: string | null) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

// What is still to pay on an invoice
const withBalance = <T extends { total: Prisma.Decimal; paidAmount: Prisma.Decimal }>(invoice: T) => ({
  ...invoice,
  balance: invoice.total.minus(invoice.paidAmount),
});

type ItemInput = {
  type: ChargeType;
  description: string;
  quantity: number;
  unitPrice: Prisma.Decimal | number;
};

const buildItemRows = (items: ItemInput[]) =>
  items.map((item) => ({
    type: item.type,
    description: item.description.trim(),
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    amount: new Prisma.Decimal(item.unitPrice).mul(item.quantity).toDecimalPlaces(2),
  }));

// total = subtotal - discount + tax
const computeTotals = (
  rows: { amount: Prisma.Decimal }[],
  discountValue: number | Prisma.Decimal,
  taxValue: number | Prisma.Decimal,
) => {
  const subtotal = rows.reduce((sum, row) => sum.plus(row.amount), new Prisma.Decimal(0));
  const discount = new Prisma.Decimal(discountValue);
  const tax = new Prisma.Decimal(taxValue);

  if (discount.gt(subtotal)) {
    throw new ApiError(httpStatus.BAD_REQUEST, InvoiceMessages.DISCOUNT_TOO_HIGH);
  }

  return { subtotal, discount, tax, total: subtotal.minus(discount).plus(tax) };
};

// INV-000001 (prefix comes from CompanySetting.invoicePrefix, default INV)
const generateInvoiceNumber = async (tx: Prisma.TransactionClient) => {
  const sequence = await tx.sequence.upsert({
    where: { key: INVOICE_SEQUENCE_KEY },
    update: { lastValue: { increment: 1 } },
    create: { key: INVOICE_SEQUENCE_KEY, lastValue: 1 },
  });

  const setting = await tx.companySetting.findUnique({
    where: { id: "default" },
    select: { invoicePrefix: true },
  });

  return `${setting?.invoicePrefix || "INV"}-${String(sequence.lastValue).padStart(6, "0")}`;
};

const findAccessibleInvoice = async (
  tx: Prisma.TransactionClient,
  id: string,
  actor: Actor,
) => {
  const scope = await getActorScope(actor);

  const invoice = await tx.invoice.findFirst({
    where: { AND: [{ id }, { shipment: scope }] },
    include: { items: true },
  });

  if (!invoice) {
    throw new ApiError(httpStatus.NOT_FOUND, InvoiceMessages.NOT_FOUND);
  }

  return invoice;
};

// ===============================
// CREATE
// Items come from the shipment's charges unless `items` is sent.
// One live (non-cancelled) invoice per shipment.
// ===============================

const createInvoice = async (payload: TCreateInvoicePayload, actor: Actor) => {
  const scope = await getActorScope(actor);

  return prisma.$transaction(async (tx) => {
    const shipment = await tx.shipment.findFirst({
      where: { AND: [{ id: payload.shipmentId }, scope] },
      select: {
        id: true,
        trackingNumber: true,
        recordStatus: true,
        senderId: true,
        receiverId: true,
        currency: true,
        charges: { orderBy: { createdAt: "asc" } },
      },
    });

    if (!shipment) {
      throw new ApiError(httpStatus.NOT_FOUND, InvoiceMessages.SHIPMENT_NOT_FOUND);
    }

    if (shipment.recordStatus === ShipmentRecordStatus.CANCELLED) {
      throw new ApiError(httpStatus.BAD_REQUEST, InvoiceMessages.SHIPMENT_CANCELLED);
    }

    const existing = await tx.invoice.findFirst({
      where: { shipmentId: shipment.id, status: { not: InvoiceStatus.CANCELLED } },
      select: { id: true },
    });

    if (existing) {
      throw new ApiError(httpStatus.CONFLICT, InvoiceMessages.ALREADY_INVOICED);
    }

    const customerId = payload.customerId ?? shipment.senderId;

    if (customerId !== shipment.senderId && customerId !== shipment.receiverId) {
      throw new ApiError(httpStatus.BAD_REQUEST, InvoiceMessages.CUSTOMER_NOT_PARTY);
    }

    const customer = await tx.customer.findUnique({ where: { id: customerId }, select: { id: true } });

    if (!customer) {
      throw new ApiError(httpStatus.NOT_FOUND, InvoiceMessages.CUSTOMER_NOT_FOUND);
    }

    // snapshot of what is billed: later charge changes do not alter the invoice
    const sourceItems: ItemInput[] = payload.items
      ? payload.items
      : shipment.charges.map((charge) => ({
          type: charge.type,
          description: charge.description?.trim() || charge.type,
          quantity: 1,
          unitPrice: charge.amount,
        }));

    if (sourceItems.length === 0) {
      throw new ApiError(httpStatus.BAD_REQUEST, InvoiceMessages.NO_ITEMS);
    }

    const rows = buildItemRows(sourceItems);
    const totals = computeTotals(rows, payload.discount ?? 0, payload.tax ?? 0);

    const issueNow = payload.issue === true;

    const invoice = await tx.invoice.create({
      data: {
        invoiceNumber: await generateInvoiceNumber(tx),
        shipmentId: shipment.id,
        customerId: customer.id,
        status: issueNow ? InvoiceStatus.ISSUED : InvoiceStatus.DRAFT,
        currency: shipment.currency,
        subtotal: totals.subtotal,
        discount: totals.discount,
        tax: totals.tax,
        total: totals.total,
        dueDate: payload.dueDate ? new Date(payload.dueDate) : null,
        notes: toNullable(payload.notes),
        createdById: actor.id,
        items: { create: rows },
      },
    });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: issueNow ? "CREATE_ISSUE" : "CREATE",
        entity: "Invoice",
        entityId: invoice.id,
        newData: {
          invoiceNumber: invoice.invoiceNumber,
          trackingNumber: shipment.trackingNumber,
          status: invoice.status,
          total: invoice.total.toString(),
        },
      },
    });

    const full = await tx.invoice.findUniqueOrThrow({
      where: { id: invoice.id },
      include: detailInclude,
    });

    return withBalance(full);
  });
};

// ===============================
// GET ALL (pagination pattern)
// ===============================

const getAllInvoices = async (
  params: {
    searchTerm?: string;
    status?: InvoiceStatus;
    customerId?: string;
    shipmentId?: string;
    from?: string;
    to?: string;
    overdue?: string;
  },
  options: IPaginationOptions,
  actor: Actor,
) => {
  const { limit, page, skip, sortBy, sortOrder } =
    paginationHelper.calculatePagination(options);

  const { searchTerm, status, customerId, shipmentId, from, to, overdue } = params;

  const scope = await getActorScope(actor);

  const conditions: Prisma.InvoiceWhereInput[] = [{ shipment: scope }];

  if (searchTerm) {
    const contains = { contains: searchTerm, mode: "insensitive" as const };

    conditions.push({
      OR: [
        { invoiceNumber: contains },
        { shipment: { trackingNumber: contains } },
        { customer: { name: contains } },
        { customer: { phone: contains } },
      ],
    });
  }

  conditions.push({
    ...(status && { status }),
    ...(customerId && { customerId }),
    ...(shipmentId && { shipmentId }),
    ...((from || to) && {
      issueDate: {
        ...(from && { gte: new Date(from) }),
        ...(to && { lte: new Date(to) }),
      },
    }),
  });

  // overdue = still unpaid and the due date has passed
  if (overdue !== undefined && String(overdue) === "true") {
    conditions.push({
      dueDate: { lt: new Date() },
      status: { in: UNPAID_INVOICE_STATUSES },
    });
  }

  const where: Prisma.InvoiceWhereInput = { AND: conditions };

  const orderBy =
    sortBy && sortOrder && INVOICE_SORTABLE_FIELDS.includes(sortBy)
      ? { [sortBy]: sortOrder }
      : { createdAt: "desc" as const };

  const [rows, total, sums] = await Promise.all([
    prisma.invoice.findMany({ where, skip, take: limit, orderBy, include: listInclude }),
    prisma.invoice.count({ where }),
    // totals of everything that matches (cancelled invoices are not money owed)
    prisma.invoice.aggregate({
      where: { AND: [where, { status: { not: InvoiceStatus.CANCELLED } }] },
      _sum: { total: true, paidAmount: true },
    }),
  ]);

  const billed = sums._sum.total ?? new Prisma.Decimal(0);
  const paid = sums._sum.paidAmount ?? new Prisma.Decimal(0);

  return {
    meta: { page, limit, total },
    totals: { billed, paid, outstanding: billed.minus(paid) },
    data: rows.map(withBalance),
  };
};

// ===============================
// GET BY ID
// ===============================

const getInvoiceById = async (id: string, actor: Actor) => {
  const scope = await getActorScope(actor);

  const invoice = await prisma.invoice.findFirst({
    where: { AND: [{ id }, { shipment: scope }] },
    include: detailInclude,
  });

  if (!invoice) {
    throw new ApiError(httpStatus.NOT_FOUND, InvoiceMessages.NOT_FOUND);
  }

  return withBalance(invoice);
};

// ===============================
// UPDATE (draft only)
// ===============================

const updateInvoice = async (id: string, payload: TUpdateInvoicePayload, actor: Actor) => {
  return prisma.$transaction(async (tx) => {
    const old = await findAccessibleInvoice(tx, id, actor);

    if (old.status !== InvoiceStatus.DRAFT) {
      throw new ApiError(httpStatus.BAD_REQUEST, InvoiceMessages.ONLY_DRAFT_EDIT);
    }

    const data: Prisma.InvoiceUncheckedUpdateInput = {};

    if (payload.dueDate !== undefined) {
      data.dueDate = payload.dueDate ? new Date(payload.dueDate) : null;
    }

    if (payload.notes !== undefined) {
      data.notes = INVOICE_NULLABLE_FIELDS.includes("notes")
        ? toNullable(payload.notes)
        : payload.notes;
    }

    // totals are always recalculated from the final items, discount and tax
    const itemsChanged = payload.items !== undefined;
    const moneyChanged = itemsChanged || payload.discount !== undefined || payload.tax !== undefined;

    if (moneyChanged) {
      const rows = itemsChanged
        ? buildItemRows(payload.items as ItemInput[])
        : old.items.map((item) => ({ amount: item.amount }));

      const totals = computeTotals(
        rows as { amount: Prisma.Decimal }[],
        payload.discount ?? old.discount,
        payload.tax ?? old.tax,
      );

      data.subtotal = totals.subtotal;
      data.discount = totals.discount;
      data.tax = totals.tax;
      data.total = totals.total;

      if (itemsChanged) {
        await tx.invoiceItem.deleteMany({ where: { invoiceId: id } });
        await tx.invoiceItem.createMany({
          data: (rows as ReturnType<typeof buildItemRows>).map((row) => ({ invoiceId: id, ...row })),
        });
      }
    }

    await tx.invoice.update({ where: { id }, data });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "UPDATE",
        entity: "Invoice",
        entityId: id,
        oldData: {
          total: old.total.toString(),
          discount: old.discount.toString(),
          tax: old.tax.toString(),
        },
        newData: JSON.parse(JSON.stringify(data)) as Prisma.InputJsonValue,
      },
    });

    const full = await tx.invoice.findUniqueOrThrow({ where: { id }, include: detailInclude });

    return withBalance(full);
  });
};

// ===============================
// ISSUE (DRAFT -> ISSUED)
// ===============================

const issueInvoice = async (id: string, actor: Actor) => {
  return prisma.$transaction(async (tx) => {
    const old = await findAccessibleInvoice(tx, id, actor);

    if (old.status !== InvoiceStatus.DRAFT) {
      throw new ApiError(httpStatus.BAD_REQUEST, InvoiceMessages.ONLY_DRAFT_ISSUE);
    }

    if (old.items.length === 0) {
      throw new ApiError(httpStatus.BAD_REQUEST, InvoiceMessages.NO_ITEMS);
    }

    await tx.invoice.update({
      where: { id },
      data: { status: InvoiceStatus.ISSUED, issueDate: new Date() },
    });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "ISSUE",
        entity: "Invoice",
        entityId: id,
        oldData: { status: old.status },
        newData: { status: InvoiceStatus.ISSUED },
      },
    });

    const full = await tx.invoice.findUniqueOrThrow({ where: { id }, include: detailInclude });

    return withBalance(full);
  });
};

// ===============================
// CANCEL (draft or issued, with no payments)
// ===============================

const cancelInvoice = async (id: string, payload: TCancelInvoicePayload, actor: Actor) => {
  return prisma.$transaction(async (tx) => {
    const old = await findAccessibleInvoice(tx, id, actor);

    if (old.status !== InvoiceStatus.DRAFT && old.status !== InvoiceStatus.ISSUED) {
      throw new ApiError(
        httpStatus.BAD_REQUEST,
        old.status === InvoiceStatus.CANCELLED
          ? InvoiceMessages.ONLY_OPEN_CANCEL
          : InvoiceMessages.HAS_PAYMENTS,
      );
    }

    // reversed payments do not count, completed ones block the cancel
    const completed = await tx.payment.count({ where: { invoiceId: id, status: "COMPLETED" } });

    if (completed > 0 || old.paidAmount.gt(0)) {
      throw new ApiError(httpStatus.CONFLICT, InvoiceMessages.HAS_PAYMENTS);
    }

    const reason = payload.reason.trim();

    await tx.invoice.update({
      where: { id },
      data: {
        status: InvoiceStatus.CANCELLED,
        notes: [old.notes, `Cancelled: ${reason}`].filter(Boolean).join(" | "),
      },
    });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "CANCEL",
        entity: "Invoice",
        entityId: id,
        oldData: { status: old.status },
        newData: { status: InvoiceStatus.CANCELLED },
        reason,
      },
    });

    const full = await tx.invoice.findUniqueOrThrow({ where: { id }, include: detailInclude });

    return withBalance(full);
  });
};

// ===============================
// DELETE (draft without payments)
// ===============================

const deleteInvoice = async (id: string, actor: Actor) => {
  return prisma.$transaction(async (tx) => {
    const old = await findAccessibleInvoice(tx, id, actor);

    const payments = await tx.payment.count({ where: { invoiceId: id } });

    if (old.status !== InvoiceStatus.DRAFT || payments > 0) {
      throw new ApiError(httpStatus.CONFLICT, InvoiceMessages.ONLY_DRAFT_DELETE);
    }

    // items are removed with the invoice
    await tx.invoice.delete({ where: { id } });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "DELETE",
        entity: "Invoice",
        entityId: id,
        oldData: {
          invoiceNumber: old.invoiceNumber,
          shipmentId: old.shipmentId,
          total: old.total.toString(),
        },
      },
    });

    return { id, message: InvoiceMessages.DELETED };
  });
};

export const InvoiceServices = {
  createInvoice,
  getAllInvoices,
  getInvoiceById,
  updateInvoice,
  issueInvoice,
  cancelInvoice,
  deleteInvoice,
};
