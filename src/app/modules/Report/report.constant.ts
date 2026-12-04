import { ShipmentStatus } from "@prisma/client";

// Reports read every matching row into memory, so ranges are capped.
export const MAX_REPORT_ROWS = 50_000;

// Max rows the frontend may pull at once for a CSV / PDF export (?all=true).
export const MAX_EXPORT_ROWS = 5_000;

// Longest date range a report accepts.
export const MAX_RANGE_DAYS = 366;

// Day boundaries for "per day" numbers. 0 = UTC (matches the UI's date presets).
// For Bangladesh time use 360 and change ymd() in report.shared.tsx to match.
export const REPORT_UTC_OFFSET_MINUTES = 0;

// Rows in the dashboard's "Recent activity" list.
export const RECENT_ACTIVITY_LIMIT = 10;

// Results per section in the quick search box.
export const QUICK_SEARCH_LIMIT = 8;

export const PROBLEM_STATUSES: ShipmentStatus[] = [
  ShipmentStatus.ON_HOLD,
  ShipmentStatus.DELAYED,
  ShipmentStatus.FAILED_DELIVERY,
  ShipmentStatus.DAMAGED,
  ShipmentStatus.LOST,
  ShipmentStatus.RETURNED,
];

export const SHIPMENT_GROUPS = [
  "day",
  "week",
  "month",
  "status",
  "originBranch",
  "destinationBranch",
  "destinationCity",
  "serviceType",
  "cargoMode",
] as const;

export const TIME_GROUPS = ["day", "week", "month"];

export const EXCEPTION_TYPES = ["exceptions", "delayed", "overdue", "returned", "delivered"] as const;

export const REVENUE_GROUPS = ["day", "month", "method", "customer"] as const;

export const ReportMessages = {
  DASHBOARD: "Dashboard retrieved successfully",
  SEARCH: "Search results retrieved successfully",
  SHIPMENTS: "Shipment report retrieved successfully",
  EXCEPTIONS: "Exception report retrieved successfully",
  REVENUE: "Revenue report retrieved successfully",
  OUTSTANDING: "Outstanding payments retrieved successfully",
  INVALID_DATE: "Dates must be valid and in YYYY-MM-DD format",
  INVALID_RANGE: "The start date must be on or before the end date",
  RANGE_TOO_LONG: `The date range can be at most ${MAX_RANGE_DAYS} days`,
  TOO_MANY_ROWS: "Too many records for this report. Narrow the date range or filters.",
} as const;
