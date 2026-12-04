import { z } from "zod";
import { EXCEPTION_TYPES, REVENUE_GROUPS, SHIPMENT_GROUPS } from "./report.constant";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use the YYYY-MM-DD format");
const positiveInt = z.string().regex(/^\d+$/, "Must be a whole number");
const flag = z.enum(["true", "false"]);

const SHIPMENT_STATUSES = [
  "BOOKED", "RECEIVED", "PROCESSING", "DISPATCHED", "IN_TRANSIT", "ARRIVED_AT_DESTINATION",
  "OUT_FOR_DELIVERY", "DELIVERED", "ON_HOLD", "DELAYED", "FAILED_DELIVERY", "DAMAGED",
  "LOST", "RETURNED", "CANCELLED",
] as const;

const CARGO_MODES = ["AIR", "SEA", "ROAD", "MULTIMODAL"] as const;

const range = { from: day.optional(), to: day.optional() };
const paging = { page: positiveInt.optional(), limit: positiveInt.optional() };

export const dashboardSchema = z.object({
  query: z.object(range),
});

export const quickSearchSchema = z.object({
  query: z.object({
    q: z.string().trim().max(100).optional(),
  }),
});

export const shipmentsReportSchema = z.object({
  query: z.object({
    ...range,
    groupBy: z.enum(SHIPMENT_GROUPS).optional(),
    branchId: z.string().optional(),
    status: z.enum(SHIPMENT_STATUSES).optional(),
    serviceTypeId: z.string().optional(),
    cargoMode: z.enum(CARGO_MODES).optional(),
  }),
});

export const exceptionsReportSchema = z.object({
  query: z.object({
    ...range,
    ...paging,
    type: z.enum(EXCEPTION_TYPES).optional(),
    status: z.enum(SHIPMENT_STATUSES).optional(),
    branchId: z.string().optional(),
    all: flag.optional(),
  }),
});

export const revenueReportSchema = z.object({
  query: z.object({
    ...range,
    groupBy: z.enum(REVENUE_GROUPS).optional(),
  }),
});

export const outstandingReportSchema = z.object({
  query: z.object({
    ...paging,
    customerId: z.string().optional(),
    all: flag.optional(),
  }),
});
