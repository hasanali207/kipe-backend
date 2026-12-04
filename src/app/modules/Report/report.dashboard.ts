import {
  DeliveryStatus,
  InvoiceStatus,
  NotificationStatus,
  PaymentStatus,
  Prisma,
  ShipmentRecordStatus,
  ShipmentStatus,
  TransferStatus,
} from "@prisma/client";
import prisma from "../../../shared/prisma";
import { TERMINAL_STATUSES } from "../shipment/shipment.constant";
import { Actor, getActorScope } from "../shipment/shipment.helpers";
import {
  MAX_REPORT_ROWS,
  QUICK_SEARCH_LIMIT,
  RECENT_ACTIVITY_LIMIT,
} from "./report.constant";
import {
  DAY_MS,
  dayEnd,
  dayKey,
  dayStart,
  eachDay,
  parseRange,
  rangeOut,
  shipmentRelation,
  todayRange,
  toNumber,
  zero,
} from "./report.helpers";

const UNPAID: InvoiceStatus[] = [InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID];
const BILLED: InvoiceStatus[] = [InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID, InvoiceStatus.PAID];
const LIVE_RECORDS: ShipmentRecordStatus[] = [ShipmentRecordStatus.BOOKED, ShipmentRecordStatus.CONFIRMED];

// ===============================
// DASHBOARD
// ===============================

const getDashboard = async (params: { from?: string; to?: string }, actor: Actor) => {
  const { from, to } = parseRange(params.from, params.to, 30);
  const scope = await getActorScope(actor);
  const relation = shipmentRelation(scope);
  const now = new Date();
  const today = todayRange(now);
  const weekAgo = new Date(now.getTime() - 7 * DAY_MS);

  // booked (not draft) in the range
  const inRange: Prisma.ShipmentWhereInput = {
    AND: [scope, { recordStatus: { not: ShipmentRecordStatus.DRAFT } }, { bookingDate: { gte: from, lte: to } }],
  };

  // real bookings that have not finished yet
  const open: Prisma.ShipmentWhereInput = {
    AND: [scope, { recordStatus: { in: LIVE_RECORDS } }, { status: { notIn: TERMINAL_STATUSES } }],
  };

  const overdue: Prisma.ShipmentWhereInput = { AND: [open, { expectedDeliveryDate: { lt: now } }] };

  const deliveredIn = (start: Date, end: Date): Prisma.ShipmentWhereInput => ({
    AND: [scope, { status: ShipmentStatus.DELIVERED }, { deliveredAt: { gte: start, lte: end } }],
  });

  const unpaidWhere: Prisma.InvoiceWhereInput = { ...relation, status: { in: UNPAID } };
  const overdueInvoiceWhere: Prisma.InvoiceWhereInput = { ...unpaidWhere, dueDate: { lt: now } };

  const [
    inRangeCount,
    openCount,
    overdueCount,
    bookedToday,
    deliveredToday,
    byStatusRows,
    deliveryRows,
    deliveredInRange,
    billedSum,
    collectedSum,
    unpaidSum,
    overdueInvoiceSum,
    transfersOnTheWay,
    awaitingConfirmation,
    draftShipments,
    draftInvoices,
    failedNotifications,
    bookedDates,
    deliveredDates,
    recentActivity,
  ] = await Promise.all([
    prisma.shipment.count({ where: inRange }),
    prisma.shipment.count({ where: open }),
    prisma.shipment.count({ where: overdue }),
    prisma.shipment.count({
      where: {
        AND: [scope, { recordStatus: { not: ShipmentRecordStatus.DRAFT } }, { bookingDate: { gte: today.start, lte: today.end } }],
      },
    }),
    prisma.shipment.count({ where: deliveredIn(today.start, today.end) }),
    prisma.shipment.groupBy({ by: ["status"], where: inRange, _count: { _all: true } }),

    // deliveries waiting right now
    prisma.delivery.groupBy({
      by: ["status"],
      where: {
        ...relation,
        status: { in: [DeliveryStatus.ASSIGNED, DeliveryStatus.OUT_FOR_DELIVERY, DeliveryStatus.FAILED] },
      },
      _count: { _all: true },
    }),
    prisma.delivery.count({
      where: { ...relation, status: DeliveryStatus.DELIVERED, completedAt: { gte: from, lte: to } },
    }),

    // money
    prisma.invoice.aggregate({
      where: { ...relation, status: { in: BILLED }, issueDate: { gte: from, lte: to } },
      _sum: { total: true },
    }),
    prisma.payment.aggregate({
      where: { ...relation, status: PaymentStatus.COMPLETED, paymentDate: { gte: from, lte: to } },
      _sum: { amount: true },
    }),
    prisma.invoice.aggregate({ where: unpaidWhere, _count: { _all: true }, _sum: { total: true, paidAmount: true } }),
    prisma.invoice.aggregate({
      where: overdueInvoiceWhere,
      _count: { _all: true },
      _sum: { total: true, paidAmount: true },
    }),

    // tasks
    prisma.shipmentTransfer.count({ where: { ...relation, status: TransferStatus.DISPATCHED } }),
    prisma.shipment.count({ where: { AND: [scope, { recordStatus: ShipmentRecordStatus.BOOKED }] } }),
    prisma.shipment.count({ where: { AND: [scope, { recordStatus: ShipmentRecordStatus.DRAFT }] } }),
    prisma.invoice.count({ where: { ...relation, status: InvoiceStatus.DRAFT } }),
    prisma.notificationLog.count({
      where: { ...relation, status: NotificationStatus.FAILED, createdAt: { gte: weekAgo } },
    }),

    // trend: only the dates are read
    prisma.shipment.findMany({ where: inRange, select: { bookingDate: true }, take: MAX_REPORT_ROWS }),
    prisma.shipment.findMany({ where: deliveredIn(from, to), select: { deliveredAt: true }, take: MAX_REPORT_ROWS }),

    prisma.shipmentEvent.findMany({
      where: relation,
      orderBy: { eventTime: "desc" },
      take: RECENT_ACTIVITY_LIMIT,
      select: {
        id: true,
        status: true,
        eventTime: true,
        location: true,
        isPublic: true,
        shipment: { select: { id: true, trackingNumber: true } },
        createdBy: { select: { name: true } },
      },
    }),
  ]);

  // every status present, zero when nothing
  const byStatus = Object.fromEntries(Object.values(ShipmentStatus).map((status) => [status, 0])) as Record<
    ShipmentStatus,
    number
  >;
  for (const row of byStatusRows) byStatus[row.status] = row._count._all;

  const deliveryCount = (status: DeliveryStatus) =>
    deliveryRows.find((row) => row.status === status)?._count._all ?? 0;

  // per-day trend
  const trendMap = new Map(eachDay(from, to).map((day) => [day, { date: day, booked: 0, delivered: 0 }]));

  for (const row of bookedDates) {
    const found = trendMap.get(dayKey(row.bookingDate));
    if (found) found.booked += 1;
  }

  for (const row of deliveredDates) {
    if (!row.deliveredAt) continue;
    const found = trendMap.get(dayKey(row.deliveredAt));
    if (found) found.delivered += 1;
  }

  const balance = (sum: { total: Prisma.Decimal | null; paidAmount: Prisma.Decimal | null }) =>
    toNumber((sum.total ?? zero()).minus(sum.paidAmount ?? zero()));

  return {
    range: rangeOut(from, to),
    shipments: {
      inRange: inRangeCount,
      open: openCount,
      overdue: overdueCount,
      bookedToday,
      deliveredToday,
      byStatus,
    },
    deliveries: {
      assigned: deliveryCount(DeliveryStatus.ASSIGNED),
      outForDelivery: deliveryCount(DeliveryStatus.OUT_FOR_DELIVERY),
      failed: deliveryCount(DeliveryStatus.FAILED),
      delivered: deliveredInRange,
    },
    billing: {
      billed: toNumber(billedSum._sum.total),
      collected: toNumber(collectedSum._sum.amount),
      outstanding: balance(unpaidSum._sum),
      unpaidInvoices: unpaidSum._count._all,
      overdueInvoices: overdueInvoiceSum._count._all,
      overdueAmount: balance(overdueInvoiceSum._sum),
    },
    // keys match the TASKS list in DashboardPage.tsx
    tasks: {
      overdueShipments: overdueCount,
      failedDeliveries: deliveryCount(DeliveryStatus.FAILED),
      overdueInvoices: overdueInvoiceSum._count._all,
      transfersOnTheWay,
      awaitingConfirmation,
      draftShipments,
      draftInvoices,
      failedNotifications,
    },
    trend: [...trendMap.values()],
    recentActivity,
  };
};

// ===============================
// QUICK SEARCH
// tracking number, manual reference, package barcode, customer name / number / phone,
// city, booking date (YYYY-MM-DD)
// ===============================

const quickSearch = async (q: string, actor: Actor) => {
  const term = q.trim();

  if (term.length < 2) return { shipments: [], customers: [] };

  const scope = await getActorScope(actor);
  const contains = { contains: term, mode: Prisma.QueryMode.insensitive };

  const person: Prisma.CustomerWhereInput = {
    OR: [{ name: contains }, { phone: contains }, { whatsapp: contains }, { customerNumber: contains }],
  };

  const match: Prisma.ShipmentWhereInput[] = [
    { trackingNumber: contains },
    { manualReference: contains },
    { packages: { some: { packageNumber: contains } } },
    { sender: person },
    { receiver: person },
    { originCity: contains },
    { destinationCity: contains },
  ];

  const day = dayStart(term);
  if (day) match.push({ bookingDate: { gte: day, lte: dayEnd(day) } });

  const [shipments, customers] = await Promise.all([
    prisma.shipment.findMany({
      where: { AND: [scope, { OR: match }] },
      orderBy: { bookingDate: "desc" },
      take: QUICK_SEARCH_LIMIT,
      select: {
        id: true,
        trackingNumber: true,
        status: true,
        recordStatus: true,
        originCity: true,
        destinationCity: true,
        bookingDate: true,
        sender: { select: { name: true } },
        receiver: { select: { name: true } },
      },
    }),
    prisma.customer.findMany({
      where: {
        OR: [
          { name: contains },
          { companyName: contains },
          { customerNumber: contains },
          { phone: contains },
          { whatsapp: contains },
          { email: contains },
          { city: contains },
        ],
      },
      orderBy: [{ isFrequent: "desc" }, { name: "asc" }],
      take: QUICK_SEARCH_LIMIT,
      select: { id: true, customerNumber: true, name: true, phone: true, city: true },
    }),
  ]);

  return { shipments, customers };
};

export const DashboardServices = { getDashboard, quickSearch };
