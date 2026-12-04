import { Prisma } from "@prisma/client";
import httpStatus from "http-status";
import ApiError from "../../errors/ApiErrors";
import {
  MAX_RANGE_DAYS,
  REPORT_UTC_OFFSET_MINUTES,
  ReportMessages,
} from "./report.constant";

export const DAY_MS = 24 * 60 * 60 * 1000;

const OFFSET_MS = REPORT_UTC_OFFSET_MINUTES * 60 * 1000;
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// ---------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------

// "YYYY-MM-DD" of the report day a moment falls on
export const dayKey = (date: Date) => new Date(date.getTime() + OFFSET_MS).toISOString().slice(0, 10);

// "YYYY-MM"
export const monthKey = (date: Date) => dayKey(date).slice(0, 7);

// Monday of the week, "YYYY-MM-DD"
export const weekKey = (date: Date) => {
  const local = new Date(date.getTime() + OFFSET_MS);
  const sinceMonday = (local.getUTCDay() + 6) % 7;

  return new Date(local.getTime() - sinceMonday * DAY_MS).toISOString().slice(0, 10);
};

// First moment of a "YYYY-MM-DD" day, or null when the text is not a real date
export const dayStart = (value: string): Date | null => {
  if (!DAY_PATTERN.test(value)) return null;

  const [year, month, day] = value.split("-").map(Number);
  const utc = Date.UTC(year, month - 1, day);

  // rejects 2026-02-30 and the like
  if (new Date(utc).toISOString().slice(0, 10) !== value) return null;

  return new Date(utc - OFFSET_MS);
};

// Last millisecond of the day that starts at `start`
export const dayEnd = (start: Date) => new Date(start.getTime() + DAY_MS - 1);

export const todayRange = (now = new Date()) => {
  const start = dayStart(dayKey(now)) as Date;
  return { start, end: dayEnd(start) };
};

// from / to query strings -> real moments (whole days). Defaults to the last `defaultDays` days.
export const parseRange = (fromRaw?: string, toRaw?: string, defaultDays = 30) => {
  const toStart = toRaw ? dayStart(toRaw) : todayRange().start;
  if (!toStart) throw new ApiError(httpStatus.BAD_REQUEST, ReportMessages.INVALID_DATE);

  const fromStart = fromRaw ? dayStart(fromRaw) : new Date(toStart.getTime() - (defaultDays - 1) * DAY_MS);
  if (!fromStart) throw new ApiError(httpStatus.BAD_REQUEST, ReportMessages.INVALID_DATE);

  if (fromStart.getTime() > toStart.getTime()) {
    throw new ApiError(httpStatus.BAD_REQUEST, ReportMessages.INVALID_RANGE);
  }

  const days = Math.round((toStart.getTime() - fromStart.getTime()) / DAY_MS) + 1;
  if (days > MAX_RANGE_DAYS) throw new ApiError(httpStatus.BAD_REQUEST, ReportMessages.RANGE_TOO_LONG);

  return { from: fromStart, to: dayEnd(toStart) };
};

// Every day key from `from` to `to`, so charts have no gaps
export const eachDay = (from: Date, to: Date) => {
  const days: string[] = [];

  for (let time = from.getTime(); time <= to.getTime(); time += DAY_MS) {
    days.push(dayKey(new Date(time)));
  }

  return days;
};

// What the API sends back for a range: plain days, like the UI sent them
export const rangeOut = (from: Date, to: Date) => ({ from: dayKey(from), to: dayKey(to) });

// ---------------------------------------------------------------------
// Money / numbers
// ---------------------------------------------------------------------

export const zero = () => new Prisma.Decimal(0);

export const toNumber = (value?: Prisma.Decimal | number | null) =>
  value === null || value === undefined ? 0 : new Prisma.Decimal(value).toNumber();

// ---------------------------------------------------------------------
// Misc
// ---------------------------------------------------------------------

export const label = (value: string) => value.replaceAll("_", " ");

export const tooMany = () => new ApiError(httpStatus.BAD_REQUEST, ReportMessages.TOO_MANY_ROWS);

// Limits invoices / payments / deliveries ... to the shipments the actor can see.
// Owner / admin get no filter at all (so rows without a shipment are kept too).
export const shipmentRelation = (scope: Prisma.ShipmentWhereInput) =>
  Object.keys(scope).length > 0 ? { shipment: scope } : {};
