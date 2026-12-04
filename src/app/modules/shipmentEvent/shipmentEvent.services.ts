import {
  Prisma,
  ShipmentRecordStatus,
  ShipmentStatus,
  UserRole,
} from "@prisma/client";
import httpStatus from "http-status";
import { paginationHelper } from "../../../helpers/paginationHelper";
import prisma from "../../../shared/prisma";
import ApiError from "../../errors/ApiErrors";
import { IPaginationOptions } from "../../interfaces/pagination";
import { Actor, getActorScope } from "../shipment/shipment.helpers";
import { ShipmentServices } from "../shipment/shipment.services";
import {
  EVENT_EDIT_WINDOW_MINUTES,
  SHIPMENT_EVENT_NULLABLE_FIELDS,
  SHIPMENT_EVENT_SORTABLE_FIELDS,
  SHIPMENT_EVENT_UPDATABLE_FIELDS,
  ShipmentEventMessages,
} from "./shipmentEvent.constant";
import {
  TBulkScanPayload,
  TCreateShipmentEventPayload,
  TScanShipmentPayload,
  TUpdateShipmentEventPayload,
} from "./shipmentEvent.validation";

// ===============================
// SHARED SELECTS
// ===============================

const listInclude = {
  shipment: {
    select: { id: true, trackingNumber: true, status: true, recordStatus: true },
  },
  branch: { select: { id: true, code: true, name: true } },
  createdBy: { select: { id: true, name: true } },
} satisfies Prisma.ShipmentEventInclude;

const toNullable = (value?: string | null) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

// ===============================
// CREATE (note-only event: the shipment status does not change)
// Status changes go through PATCH /shipments/:id/status or the scan endpoints.
// ===============================

const createShipmentEvent = async (
  payload: TCreateShipmentEventPayload,
  actor: Actor,
) => {
  const notes = toNullable(payload.notes);
  const publicNote = toNullable(payload.publicNote);
  const location = toNullable(payload.location);

  if (!notes && !publicNote && !location) {
    throw new ApiError(httpStatus.BAD_REQUEST, ShipmentEventMessages.EMPTY_NOTE);
  }

  const eventTime = payload.eventTime ? new Date(payload.eventTime) : new Date();

  if (eventTime.getTime() > Date.now() + 5 * 60 * 1000) {
    throw new ApiError(httpStatus.BAD_REQUEST, ShipmentEventMessages.FUTURE_EVENT);
  }

  const scope = await getActorScope(actor);

  return prisma.$transaction(async (tx) => {
    const shipment = await tx.shipment.findFirst({
      where: { AND: [{ id: payload.shipmentId }, scope] },
      select: { id: true, status: true, recordStatus: true, currentBranchId: true },
    });

    if (!shipment) {
      throw new ApiError(httpStatus.NOT_FOUND, ShipmentEventMessages.SHIPMENT_NOT_FOUND);
    }

    if (shipment.recordStatus === ShipmentRecordStatus.DRAFT) {
      throw new ApiError(httpStatus.BAD_REQUEST, ShipmentEventMessages.DRAFT_SHIPMENT);
    }

    if (payload.branchId) {
      const branch = await tx.branch.findUnique({
        where: { id: payload.branchId },
        select: { isActive: true },
      });

      if (!branch) {
        throw new ApiError(httpStatus.NOT_FOUND, ShipmentEventMessages.BRANCH_NOT_FOUND);
      }

      if (!branch.isActive) {
        throw new ApiError(httpStatus.BAD_REQUEST, ShipmentEventMessages.BRANCH_INACTIVE);
      }
    }

    const event = await tx.shipmentEvent.create({
      data: {
        shipmentId: shipment.id,
        status: shipment.status,
        branchId: payload.branchId ?? shipment.currentBranchId,
        location,
        notes,
        publicNote,
        isPublic: payload.isPublic ?? false,
        eventTime,
        createdById: actor.id,
      },
      include: listInclude,
    });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "CREATE",
        entity: "ShipmentEvent",
        entityId: event.id,
        newData: {
          shipmentId: shipment.id,
          status: shipment.status,
          isPublic: event.isPublic,
        },
      },
    });

    return event;
  });
};

// ===============================
// GET ALL (pagination pattern)
// ===============================

const getAllShipmentEvents = async (
  params: {
    searchTerm?: string;
    shipmentId?: string;
    status?: ShipmentStatus;
    branchId?: string;
    isPublic?: string;
    from?: string;
    to?: string;
  },
  options: IPaginationOptions,
  actor: Actor,
) => {
  const { limit, page, skip, sortBy, sortOrder } =
    paginationHelper.calculatePagination(options);

  const { searchTerm, shipmentId, status, branchId, isPublic, from, to } = params;

  const scope = await getActorScope(actor);

  const conditions: Prisma.ShipmentEventWhereInput[] = [{ shipment: scope }];

  if (searchTerm) {
    const contains = { contains: searchTerm, mode: "insensitive" as const };

    conditions.push({
      OR: [
        { location: contains },
        { notes: contains },
        { publicNote: contains },
        { shipment: { trackingNumber: contains } },
        { branch: { name: contains } },
      ],
    });
  }

  conditions.push({
    ...(shipmentId && { shipmentId }),
    ...(status && { status }),
    ...(branchId && { branchId }),
    ...(isPublic !== undefined && { isPublic: String(isPublic) === "true" }),
    ...((from || to) && {
      eventTime: {
        ...(from && { gte: new Date(from) }),
        ...(to && { lte: new Date(to) }),
      },
    }),
  });

  const where: Prisma.ShipmentEventWhereInput = { AND: conditions };

  const orderBy =
    sortBy && sortOrder && SHIPMENT_EVENT_SORTABLE_FIELDS.includes(sortBy)
      ? { [sortBy]: sortOrder }
      : { eventTime: "desc" as const };

  const [data, total] = await Promise.all([
    prisma.shipmentEvent.findMany({ where, skip, take: limit, orderBy, include: listInclude }),
    prisma.shipmentEvent.count({ where }),
  ]);

  return {
    meta: { page, limit, total },
    data,
  };
};

// ===============================
// GET BY ID
// ===============================

const getShipmentEventById = async (id: string, actor: Actor) => {
  const scope = await getActorScope(actor);

  const event = await prisma.shipmentEvent.findFirst({
    where: { AND: [{ id }, { shipment: scope }] },
    include: listInclude,
  });

  if (!event) {
    throw new ApiError(httpStatus.NOT_FOUND, ShipmentEventMessages.NOT_FOUND);
  }

  return event;
};

// ===============================
// UPDATE (wording and visibility only)
// Owner / admin: any event. Branch staff: own event within the typo window.
// ===============================

const updateShipmentEvent = async (
  id: string,
  payload: TUpdateShipmentEventPayload,
  actor: Actor,
) => {
  const scope = await getActorScope(actor);

  return prisma.$transaction(async (tx) => {
    const old = await tx.shipmentEvent.findFirst({
      where: { AND: [{ id }, { shipment: scope }] },
    });

    if (!old) {
      throw new ApiError(httpStatus.NOT_FOUND, ShipmentEventMessages.NOT_FOUND);
    }

    if (actor.role === UserRole.BRANCH_STAFF) {
      const ageMinutes = (Date.now() - old.createdAt.getTime()) / 60000;

      if (old.createdById !== actor.id || ageMinutes > EVENT_EDIT_WINDOW_MINUTES) {
        throw new ApiError(httpStatus.FORBIDDEN, ShipmentEventMessages.EDIT_FORBIDDEN);
      }
    }

    const data: Record<string, unknown> = {};

    for (const key of SHIPMENT_EVENT_UPDATABLE_FIELDS) {
      const value = (payload as Record<string, unknown>)[key];
      if (value === undefined) continue;

      data[key] =
        typeof value === "string" && SHIPMENT_EVENT_NULLABLE_FIELDS.includes(key)
          ? toNullable(value)
          : value;
    }

    const updated = await tx.shipmentEvent.update({
      where: { id },
      data: data as Prisma.ShipmentEventUncheckedUpdateInput,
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
        entity: "ShipmentEvent",
        entityId: id,
        oldData: oldData as Prisma.InputJsonValue,
        newData: data as Prisma.InputJsonValue,
      },
    });

    return updated;
  });
};

// ===============================
// SCAN: tracking number / manual reference / package barcode -> status update
// Reuses the shipment status rules (forward-only flow, exceptions, finished).
// ===============================

const scanShipment = async (payload: TScanShipmentPayload, actor: Actor) => {
  const { code, ...statusPayload } = payload;

  const found = await ShipmentServices.lookupShipment(code, actor);
  const result = await ShipmentServices.updateShipmentStatus(found.id, statusPayload, actor);

  return {
    ...result,
    code: code.trim().toUpperCase(),
    matchedPackageNumber: found.matchedPackageNumber,
  };
};

// ===============================
// BULK SCAN: same status for many codes (each one is independent,
// so one bad code does not stop the others)
// ===============================

type BulkResult = {
  code: string;
  shipmentId?: string;
  success: boolean;
  trackingNumber?: string;
  status?: ShipmentStatus;
  message?: string;
};

const bulkScan = async (payload: TBulkScanPayload, actor: Actor) => {
  const { codes, ...statusPayload } = payload;

  const uniqueCodes = [...new Set(codes.map((item) => item.trim().toUpperCase()))];
  const handledShipments = new Set<string>();
  const results: BulkResult[] = [];

  for (const code of uniqueCodes) {
    try {
      const found = await ShipmentServices.lookupShipment(code, actor);

      // several package barcodes of one shipment count once
      if (handledShipments.has(found.id)) {
        results.push({
          code,
          success: false,
          trackingNumber: found.trackingNumber,
          message: ShipmentEventMessages.DUPLICATE_SHIPMENT,
        });
        continue;
      }

      handledShipments.add(found.id);

      const updated = await ShipmentServices.updateShipmentStatus(found.id, statusPayload, actor);

      results.push({
        code,
        success: true,
        shipmentId: updated.shipment.id,
        trackingNumber: updated.shipment.trackingNumber,
        status: updated.shipment.status,
      });
    } catch (error: any) {
      results.push({
        code,
        success: false,
        message: error?.message || "Failed",
      });
    }
  }

  const succeeded = results.filter((item) => item.success).length;

  return {
    summary: {
      total: results.length,
      succeeded,
      failed: results.length - succeeded,
    },
    results,
  };
};

export const ShipmentEventServices = {
  createShipmentEvent,
  getAllShipmentEvents,
  getShipmentEventById,
  updateShipmentEvent,
  scanShipment,
  bulkScan,
};
