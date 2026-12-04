import { Prisma } from "@prisma/client";
import httpStatus from "http-status";
import { paginationHelper } from "../../../helpers/paginationHelper";
import prisma from "../../../shared/prisma";
import ApiError from "../../errors/ApiErrors";
import { IPaginationOptions } from "../../interfaces/pagination";
import { Actor } from "../shipment/shipment.helpers";
import {
  AUDIT_LOG_SORTABLE_FIELDS,
  AuditLogMessages,
  MAX_EXPORT_ROWS,
} from "./auditLog.constant";
import { TPurgeAuditLogsPayload } from "./auditLog.validation";

type Filters = {
  searchTerm?: string;
  entity?: string;
  action?: string;
  userId?: string;
  entityId?: string;
  from?: string;
  to?: string;
};

const userSelect = { select: { id: true, name: true, email: true, role: true } };

const listInclude = { user: userSelect } satisfies Prisma.AuditLogInclude;

// The same filters are used by the list and by the CSV export
const buildWhere = (filters: Filters): Prisma.AuditLogWhereInput => {
  const { searchTerm, entity, action, userId, entityId, from, to } = filters;

  const conditions: Prisma.AuditLogWhereInput[] = [];

  if (searchTerm) {
    const contains = { contains: searchTerm, mode: "insensitive" as const };

    conditions.push({
      OR: [
        { action: contains },
        { entity: contains },
        { entityId: contains },
        { reason: contains },
        { user: { name: contains } },
        { user: { email: contains } },
      ],
    });
  }

  conditions.push({
    ...(entity && { entity }),
    ...(action && { action }),
    ...(userId && { userId }),
    ...(entityId && { entityId }),
    ...((from || to) && {
      createdAt: {
        ...(from && { gte: new Date(from) }),
        ...(to && { lte: new Date(to) }),
      },
    }),
  });

  return { AND: conditions };
};

// ===============================
// GET ALL (pagination pattern)
// ===============================

const getAllAuditLogs = async (filters: Filters, options: IPaginationOptions) => {
  const { limit, page, skip, sortBy, sortOrder } = paginationHelper.calculatePagination(options);

  const where = buildWhere(filters);

  const orderBy =
    sortBy && sortOrder && AUDIT_LOG_SORTABLE_FIELDS.includes(sortBy)
      ? { [sortBy]: sortOrder }
      : { createdAt: "desc" as const };

  const [data, total] = await Promise.all([
    prisma.auditLog.findMany({ where, skip, take: limit, orderBy, include: listInclude }),
    prisma.auditLog.count({ where }),
  ]);

  return { meta: { page, limit, total }, data };
};

// ===============================
// GET BY ID (with the old and new values)
// ===============================

const getAuditLogById = async (id: string) => {
  const log = await prisma.auditLog.findUnique({ where: { id }, include: listInclude });

  if (!log) {
    throw new ApiError(httpStatus.NOT_FOUND, AuditLogMessages.NOT_FOUND);
  }

  return log;
};

// ===============================
// FACETS (what can be filtered on, with counts)
// ===============================

const getFacets = async () => {
  const [entities, actions] = await Promise.all([
    prisma.auditLog.groupBy({ by: ["entity"], _count: { _all: true }, orderBy: { _count: { entity: "desc" } } }),
    prisma.auditLog.groupBy({ by: ["action"], _count: { _all: true }, orderBy: { _count: { action: "desc" } } }),
  ]);

  return {
    entities: entities.map((item) => ({ value: item.entity, count: item._count._all })),
    actions: actions.map((item) => ({ value: item.action, count: item._count._all })),
  };
};

// ===============================
// EXPORT (CSV of everything that matches the filters)
// ===============================

// Quotes the cell, and stops spreadsheet formulas (=, +, -, @) from running
const csvCell = (value: unknown) => {
  let text = value === null || value === undefined ? "" : typeof value === "string" ? value : JSON.stringify(value);

  if (/^[=+\-@]/.test(text)) text = `'${text}`;

  return `"${text.replace(/"/g, '""')}"`;
};

const exportAuditLogs = async (filters: Filters) => {
  const rows = await prisma.auditLog.findMany({
    where: buildWhere(filters),
    orderBy: { createdAt: "desc" },
    take: MAX_EXPORT_ROWS,
    include: listInclude,
  });

  const header = [
    "Time",
    "User",
    "Email",
    "Role",
    "Action",
    "Entity",
    "Entity ID",
    "Reason",
    "Old data",
    "New data",
  ];

  const lines = rows.map((row) =>
    [
      row.createdAt.toISOString(),
      row.user?.name,
      row.user?.email,
      row.user?.role,
      row.action,
      row.entity,
      row.entityId,
      row.reason,
      row.oldData,
      row.newData,
    ]
      .map(csvCell)
      .join(","),
  );

  return [header.map(csvCell).join(","), ...lines].join("\r\n");
};

// ===============================
// PURGE EXPIRED (retention policy)
// Deletes logs older than CompanySetting.retentionDays. A dry run (default) only counts.
// ===============================

const purgeExpired = async (payload: TPurgeAuditLogsPayload, actor: Actor) => {
  const dryRun = payload.dryRun ?? true;

  const setting = await prisma.companySetting.findUnique({
    where: { id: "default" },
    select: { retentionDays: true },
  });

  if (!setting?.retentionDays) {
    throw new ApiError(httpStatus.BAD_REQUEST, AuditLogMessages.NO_RETENTION);
  }

  const cutoff = new Date(Date.now() - setting.retentionDays * 24 * 60 * 60 * 1000);
  const where: Prisma.AuditLogWhereInput = { createdAt: { lt: cutoff } };

  const count = await prisma.auditLog.count({ where });

  if (dryRun || count === 0) {
    return { dryRun: true, retentionDays: setting.retentionDays, cutoff, count };
  }

  await prisma.auditLog.deleteMany({ where });

  // the purge itself is recorded
  await prisma.auditLog.create({
    data: {
      userId: actor.id,
      action: "PURGE",
      entity: "AuditLog",
      entityId: "retention",
      newData: { deleted: count, olderThan: cutoff.toISOString(), retentionDays: setting.retentionDays },
    },
  });

  return { dryRun: false, retentionDays: setting.retentionDays, cutoff, count };
};

export const AuditLogServices = {
  getAllAuditLogs,
  getAuditLogById,
  getFacets,
  exportAuditLogs,
  purgeExpired,
};
