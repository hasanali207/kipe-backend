import {
  CargoMode,
  InvoiceStatus,
  PaymentStatus,
  Prisma,
  ShipmentRecordStatus,
  ShipmentStatus,
} from "@prisma/client";
import { paginationHelper } from "../../../helpers/paginationHelper";
import prisma from "../../../shared/prisma";
import { IPaginationOptions } from "../../interfaces/pagination";
import { TERMINAL_STATUSES } from "../shipment/shipment.constant";
import { Actor, getActorScope } from "../shipment/shipment.helpers";
import {
  MAX_EXPORT_ROWS,
  MAX_REPORT_ROWS,
  PROBLEM_STATUSES,
  TIME_GROUPS,
} from "./report.constant";
import { DashboardServices } from "./report.dashboard";
import {
  DAY_MS,
  dayKey,
  eachDay,
  label,
  monthKey,
  parseRange,
  rangeOut,
  shipmentRelation,
  tooMany,
  toNumber,
  weekKey,
  zero,
} from "./report.helpers";

const notDraft: Prisma.ShipmentWhereInput = { recordStatus: { not: ShipmentRecordStatus.DRAFT } };

const UNPAID: InvoiceStatus[] = [InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID];
const BILLED: InvoiceStatus[] = [InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID, InvoiceStatus.PAID];

// a branch filter matches shipments that start, end or currently are at the branch
const branchFilter = (branchId?: string): Prisma.ShipmentWhereInput =>
  branchId
    ? {
        OR: [{ originBranchId: branchId }, { destinationBranchId: branchId }, { currentBranchId: branchId }],
      }
    : {};

// ?all=true -> every row (for the frontend CSV / PDF export), no paging
const wantsAll = (value?: string) => value === "true";

// ===============================
// SHIPMENT VOLUME
// group by: day, week, month, status, originBranch, destinationBranch,
// destinationCity, serviceType, cargoMode
// ===============================

type ShipmentFilters = {
  from?: string;
  to?: string;
  groupBy?: string;
  branchId?: string;
  status?: string;
  serviceTypeId?: string;
  cargoMode?: string;
};

type VolumeGroup = {
  key: string;
  label: string;
  shipments: number;
  packages: number;
  weight: Prisma.Decimal;
  declaredValue: Prisma.Decimal;
};

const emptyGroup = (key: string, text: string): VolumeGroup => ({
  key,
  label: text,
  shipments: 0,
  packages: 0,
  weight: zero(),
  declaredValue: zero(),
});

const shipmentsReport = async (params: ShipmentFilters, actor: Actor) => {
  const { from, to } = parseRange(params.from, params.to, 30);
  const groupBy = params.groupBy ?? "day";
  const scope = await getActorScope(actor);

  const where: Prisma.ShipmentWhereInput = {
    AND: [
      scope,
      notDraft,
      { bookingDate: { gte: from, lte: to } },
      branchFilter(params.branchId),
      {
        ...(params.status && { status: params.status as ShipmentStatus }),
        ...(params.serviceTypeId && { serviceTypeId: params.serviceTypeId }),
        ...(params.cargoMode && { cargoMode: params.cargoMode as CargoMode }),
      },
    ],
  };

  const rows = await prisma.shipment.findMany({
    where,
    take: MAX_REPORT_ROWS + 1,
    select: {
      bookingDate: true,
      status: true,
      cargoMode: true,
      destinationCity: true,
      packageCount: true,
      totalWeight: true,
      declaredValue: true,
      originBranch: { select: { id: true, name: true } },
      destinationBranch: { select: { id: true, name: true } },
      serviceType: { select: { id: true, name: true } },
    },
  });

  if (rows.length > MAX_REPORT_ROWS) throw tooMany();

  const keyOf = (row: (typeof rows)[number]): { key: string; label: string } => {
    switch (groupBy) {
      case "week": {
        const key = weekKey(row.bookingDate);
        return { key, label: `Week of ${key}` };
      }
      case "month": {
        const key = monthKey(row.bookingDate);
        return { key, label: key };
      }
      case "status":
        return { key: row.status, label: label(row.status) };
      case "originBranch":
        return { key: row.originBranch?.id ?? "none", label: row.originBranch?.name ?? "No branch" };
      case "destinationBranch":
        return { key: row.destinationBranch?.id ?? "none", label: row.destinationBranch?.name ?? "No branch" };
      case "destinationCity":
        return { key: row.destinationCity.trim().toLowerCase(), label: row.destinationCity.trim() };
      case "serviceType":
        return { key: row.serviceType.id, label: row.serviceType.name };
      case "cargoMode":
        return { key: row.cargoMode, label: row.cargoMode };
      default: {
        const key = dayKey(row.bookingDate);
        return { key, label: key };
      }
    }
  };

  const groups = new Map<string, VolumeGroup>();

  // days with no shipments still appear, so the table / chart has no gaps
  if (groupBy === "day") {
    for (const day of eachDay(from, to)) groups.set(day, emptyGroup(day, day));
  }

  for (const row of rows) {
    const { key, label: text } = keyOf(row);
    const group = groups.get(key) ?? emptyGroup(key, text);

    group.shipments += 1;
    group.packages += row.packageCount;
    group.weight = group.weight.plus(row.totalWeight);
    group.declaredValue = group.declaredValue.plus(row.declaredValue ?? zero());

    groups.set(key, group);
  }

  const list = [...groups.values()].sort(
    TIME_GROUPS.includes(groupBy) ? (a, b) => a.key.localeCompare(b.key) : (a, b) => b.shipments - a.shipments,
  );

  return {
    range: rangeOut(from, to),
    groupBy,
    rows: list.map((item) => ({
      key: item.key,
      label: item.label,
      shipments: item.shipments,
      packages: item.packages,
      weight: toNumber(item.weight),
      declaredValue: toNumber(item.declaredValue),
    })),
    totals: {
      shipments: list.reduce((sum, item) => sum + item.shipments, 0),
      packages: list.reduce((sum, item) => sum + item.packages, 0),
      weight: toNumber(list.reduce((sum, item) => sum.plus(item.weight), zero())),
      declaredValue: toNumber(list.reduce((sum, item) => sum.plus(item.declaredValue), zero())),
    },
  };
};

// ===============================
// EXCEPTIONS: exceptions, delayed, overdue, returned, delivered
// ===============================

type ExceptionFilters = {
  from?: string;
  to?: string;
  type?: string;
  status?: string;
  branchId?: string;
  all?: string;
};

const exceptionWhere = async (params: ExceptionFilters, actor: Actor) => {
  const { from, to } = parseRange(params.from, params.to, 30);
  const type = params.type ?? "exceptions";
  const scope = await getActorScope(actor);
  const now = new Date();

  const booked: Prisma.ShipmentWhereInput = { bookingDate: { gte: from, lte: to } };
  const overdue: Prisma.ShipmentWhereInput = {
    expectedDeliveryDate: { lt: now },
    status: { notIn: TERMINAL_STATUSES },
    recordStatus: { not: ShipmentRecordStatus.CANCELLED },
  };

  let typeWhere: Prisma.ShipmentWhereInput;

  switch (type) {
    case "delivered":
      typeWhere = { status: ShipmentStatus.DELIVERED, deliveredAt: { gte: from, lte: to } };
      break;
    case "returned":
      typeWhere = { AND: [booked, { status: ShipmentStatus.RETURNED }] };
      break;
    case "overdue":
      typeWhere = { AND: [booked, overdue] };
      break;
    case "delayed":
      typeWhere = { AND: [booked, { OR: [{ status: ShipmentStatus.DELAYED }, overdue] }] };
      break;
    default:
      typeWhere = { AND: [booked, { status: { in: PROBLEM_STATUSES } }] };
  }

  const where: Prisma.ShipmentWhereInput = {
    AND: [
      scope,
      notDraft,
      typeWhere,
      branchFilter(params.branchId),
      params.status ? { status: params.status as ShipmentStatus } : {},
    ],
  };

  return { where, type, from, to, now };
};

const exceptionSelect = {
  id: true,
  trackingNumber: true,
  status: true,
  originCity: true,
  destinationCity: true,
  bookingDate: true,
  expectedDeliveryDate: true,
  deliveredAt: true,
  sender: { select: { name: true, phone: true } },
  receiver: { select: { name: true, phone: true } },
  currentBranch: { select: { name: true } },
} satisfies Prisma.ShipmentSelect;

const withDaysLate = <T extends { expectedDeliveryDate: Date | null; deliveredAt: Date | null }>(
  row: T,
  now: Date,
) => {
  const expected = row.expectedDeliveryDate?.getTime();
  const end = row.deliveredAt?.getTime() ?? now.getTime();

  return { ...row, daysLate: expected && end > expected ? Math.ceil((end - expected) / DAY_MS) : 0 };
};

const exceptionsReport = async (params: ExceptionFilters, options: IPaginationOptions, actor: Actor) => {
  const all = wantsAll(params.all);
  const pagination = paginationHelper.calculatePagination(options);
  const { where, type, from, to, now } = await exceptionWhere(params, actor);

  const [total, byStatus] = await Promise.all([
    prisma.shipment.count({ where }),
    prisma.shipment.groupBy({ by: ["status"], where, _count: { _all: true } }),
  ]);

  if (all && total > MAX_EXPORT_ROWS) throw tooMany();

  const rows = await prisma.shipment.findMany({
    where,
    skip: all ? 0 : pagination.skip,
    take: all ? MAX_EXPORT_ROWS : pagination.limit,
    orderBy: type === "delivered" ? { deliveredAt: "desc" } : { bookingDate: "desc" },
    select: exceptionSelect,
  });

  return {
    type,
    range: rangeOut(from, to),
    meta: {
      page: all ? 1 : pagination.page,
      limit: all ? total : pagination.limit,
      total,
    },
    summary: byStatus
      .map((item) => ({ status: item.status, count: item._count._all }))
      .sort((a, b) => b.count - a.count),
    data: rows.map((row) => withDaysLate(row, now)),
  };
};

// ===============================
// REVENUE: billed (issued invoices) and collected (completed payments)
// group by: day, month, method, customer
// ===============================

type RevenueFilters = { from?: string; to?: string; groupBy?: string };

type RevenueRow = {
  key: string;
  label: string;
  billed: number | null;
  collected: number;
  outstanding: number | null;
};

const revenueReport = async (params: RevenueFilters, actor: Actor) => {
  const { from, to } = parseRange(params.from, params.to, 30);
  const groupBy = params.groupBy ?? "day";
  const scope = await getActorScope(actor);
  const relation = shipmentRelation(scope);

  const invoiceWhere: Prisma.InvoiceWhereInput = {
    ...relation,
    status: { in: BILLED },
    issueDate: { gte: from, lte: to },
  };

  const paymentWhere: Prisma.PaymentWhereInput = {
    ...relation,
    status: PaymentStatus.COMPLETED,
    paymentDate: { gte: from, lte: to },
  };

  let rows: RevenueRow[] = [];

  if (groupBy === "day" || groupBy === "month") {
    const bucket = groupBy === "day" ? dayKey : monthKey;

    const [invoices, payments] = await Promise.all([
      prisma.invoice.findMany({
        where: invoiceWhere,
        select: { issueDate: true, total: true },
        take: MAX_REPORT_ROWS + 1,
      }),
      prisma.payment.findMany({
        where: paymentWhere,
        select: { paymentDate: true, amount: true },
        take: MAX_REPORT_ROWS + 1,
      }),
    ]);

    if (invoices.length > MAX_REPORT_ROWS || payments.length > MAX_REPORT_ROWS) throw tooMany();

    const map = new Map<string, { billed: Prisma.Decimal; collected: Prisma.Decimal }>();

    if (groupBy === "day") {
      for (const day of eachDay(from, to)) map.set(day, { billed: zero(), collected: zero() });
    }

    const entry = (key: string) => {
      const found = map.get(key) ?? { billed: zero(), collected: zero() };
      map.set(key, found);
      return found;
    };

    for (const item of invoices) {
      const found = entry(bucket(item.issueDate));
      found.billed = found.billed.plus(item.total);
    }

    for (const item of payments) {
      const found = entry(bucket(item.paymentDate));
      found.collected = found.collected.plus(item.amount);
    }

    rows = [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => ({
        key,
        label: key,
        billed: toNumber(value.billed),
        collected: toNumber(value.collected),
        outstanding: null,
      }));
  } else if (groupBy === "method") {
    const groups = await prisma.payment.groupBy({
      by: ["method"],
      where: paymentWhere,
      _sum: { amount: true },
      orderBy: { _sum: { amount: "desc" } },
    });

    rows = groups.map((item) => ({
      key: item.method,
      label: label(item.method),
      billed: null,
      collected: toNumber(item._sum.amount),
      outstanding: null,
    }));
  } else {
    // customer: top 20 by billed amount in the range
    const groups = await prisma.invoice.groupBy({
      by: ["customerId"],
      where: invoiceWhere,
      _sum: { total: true, paidAmount: true },
      orderBy: { _sum: { total: "desc" } },
      take: 20,
    });

    const customers = await prisma.customer.findMany({
      where: { id: { in: groups.map((item) => item.customerId) } },
      select: { id: true, name: true, customerNumber: true },
    });

    const names = new Map(customers.map((item) => [item.id, `${item.name} (${item.customerNumber})`]));

    rows = groups.map((item) => {
      const billed = item._sum.total ?? zero();
      const paid = item._sum.paidAmount ?? zero();

      return {
        key: item.customerId,
        label: names.get(item.customerId) ?? item.customerId,
        billed: toNumber(billed),
        collected: toNumber(paid),
        outstanding: toNumber(billed.minus(paid)),
      };
    });
  }

  const [billedSum, collectedSum, unpaidSum] = await Promise.all([
    prisma.invoice.aggregate({ where: invoiceWhere, _sum: { total: true } }),
    prisma.payment.aggregate({ where: paymentWhere, _sum: { amount: true } }),
    // owed right now, not limited to the range
    prisma.invoice.aggregate({
      where: { ...relation, status: { in: UNPAID } },
      _sum: { total: true, paidAmount: true },
    }),
  ]);

  return {
    range: rangeOut(from, to),
    groupBy,
    rows,
    totals: {
      billed: toNumber(billedSum._sum.total),
      collected: toNumber(collectedSum._sum.amount),
      outstandingNow: toNumber((unpaidSum._sum.total ?? zero()).minus(unpaidSum._sum.paidAmount ?? zero())),
    },
  };
};

// ===============================
// OUTSTANDING PAYMENTS: unpaid invoices with aging (date range does not apply)
// ===============================

const AGING = [
  { bucket: "Not due", min: 0, max: 0 },
  { bucket: "1-30 days", min: 1, max: 30 },
  { bucket: "31-60 days", min: 31, max: 60 },
  { bucket: "61-90 days", min: 61, max: 90 },
  { bucket: "Over 90 days", min: 91, max: Number.POSITIVE_INFINITY },
];

const outstandingReport = async (
  params: { customerId?: string; all?: string },
  options: IPaginationOptions,
  actor: Actor,
) => {
  const all = wantsAll(params.all);
  const pagination = paginationHelper.calculatePagination(options);
  const scope = await getActorScope(actor);
  const relation = shipmentRelation(scope);
  const now = new Date();

  const invoices = await prisma.invoice.findMany({
    where: { ...relation, status: { in: UNPAID }, ...(params.customerId ? { customerId: params.customerId } : {}) },
    take: MAX_REPORT_ROWS + 1,
    select: {
      id: true,
      invoiceNumber: true,
      issueDate: true,
      dueDate: true,
      total: true,
      paidAmount: true,
      currency: true,
      customer: { select: { id: true, name: true, phone: true } },
      shipment: { select: { id: true, trackingNumber: true } },
    },
  });

  if (invoices.length > MAX_REPORT_ROWS) throw tooMany();

  // most overdue first, then the biggest balance
  const rows = invoices
    .map((item) => {
      const balance = item.total.minus(item.paidAmount);
      const daysOverdue =
        item.dueDate && item.dueDate.getTime() < now.getTime()
          ? Math.ceil((now.getTime() - item.dueDate.getTime()) / DAY_MS)
          : 0;

      return { ...item, balance, daysOverdue };
    })
    .sort((a, b) => b.daysOverdue - a.daysOverdue || b.balance.comparedTo(a.balance));

  if (all && rows.length > MAX_EXPORT_ROWS) throw tooMany();

  const sumOf = (list: typeof rows) => toNumber(list.reduce((sum, row) => sum.plus(row.balance), zero()));

  const aging = AGING.map((range) => {
    const inRange = rows.filter((row) => row.daysOverdue >= range.min && row.daysOverdue <= range.max);
    return { bucket: range.bucket, count: inRange.length, amount: sumOf(inRange) };
  });

  const byCustomer = new Map<string, { customerId: string; name: string; count: number; amount: Prisma.Decimal }>();

  for (const row of rows) {
    const found = byCustomer.get(row.customer.id) ?? {
      customerId: row.customer.id,
      name: row.customer.name,
      count: 0,
      amount: zero(),
    };

    found.count += 1;
    found.amount = found.amount.plus(row.balance);
    byCustomer.set(row.customer.id, found);
  }

  const pageRows = all ? rows : rows.slice(pagination.skip, pagination.skip + pagination.limit);

  return {
    asOf: now,
    meta: {
      page: all ? 1 : pagination.page,
      limit: all ? rows.length : pagination.limit,
      total: rows.length,
    },
    totals: {
      invoices: rows.length,
      outstanding: sumOf(rows),
      overdue: sumOf(rows.filter((row) => row.daysOverdue > 0)),
    },
    aging,
    byCustomer: [...byCustomer.values()]
      .sort((a, b) => b.amount.comparedTo(a.amount))
      .slice(0, 20)
      .map((item) => ({ ...item, amount: toNumber(item.amount) })),
    data: pageRows.map((row) => ({
      id: row.id,
      invoiceNumber: row.invoiceNumber,
      issueDate: row.issueDate,
      dueDate: row.dueDate,
      currency: row.currency,
      total: toNumber(row.total),
      paid: toNumber(row.paidAmount),
      balance: toNumber(row.balance),
      daysOverdue: row.daysOverdue,
      customer: row.customer,
      shipment: row.shipment,
    })),
  };
};

export const ReportServices = {
  getDashboard: DashboardServices.getDashboard,
  quickSearch: DashboardServices.quickSearch,
  shipmentsReport,
  exceptionsReport,
  revenueReport,
  outstandingReport,
};
