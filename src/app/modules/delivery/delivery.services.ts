import {
  AttemptStatus,
  DeliveryStatus,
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
import {
  Actor,
  assertStatusTransition,
  getActorScope,
  getReachedFlowIndex,
} from "../shipment/shipment.helpers";
import {
  DELIVERY_ALLOWED_SHIPMENT_STATUSES,
  DELIVERY_NULLABLE_FIELDS,
  DELIVERY_SEQUENCE_KEY,
  DELIVERY_SORTABLE_FIELDS,
  DELIVERY_UPDATABLE_FIELDS,
  DeliveryMessages,
  OPEN_DELIVERY_STATUSES,
} from "./delivery.constant";
import {
  TCancelDeliveryPayload,
  TCreateDeliveryPayload,
  TDeliveryAttemptPayload,
  TUpdateDeliveryPayload,
} from "./delivery.validation";

// ===============================
// SHARED SELECTS
// ===============================

const shipmentRef = {
  select: {
    id: true,
    trackingNumber: true,
    status: true,
    recordStatus: true,
    currentBranchId: true,
    destinationCity: true,
    deliveryAddress: true,
    packageCount: true,
    totalWeight: true,
    receiver: { select: { id: true, name: true, phone: true } },
  },
};

const driverRef = { select: { id: true, name: true, phone: true } };

const listInclude = {
  shipment: shipmentRef,
  assignedTo: driverRef,
  _count: { select: { attempts: true } },
} satisfies Prisma.DeliveryInclude;

const detailInclude = {
  shipment: shipmentRef,
  assignedTo: driverRef,
  attempts: {
    orderBy: { attemptNumber: "desc" as const },
    include: { attemptedBy: { select: { id: true, name: true } } },
  },
  _count: { select: { attempts: true } },
} satisfies Prisma.DeliveryInclude;

// ===============================
// SMALL HELPERS
// ===============================

const toNullable = (value?: string | null) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

const assertNotFuture = (date: Date) => {
  if (date.getTime() > Date.now() + 5 * 60 * 1000) {
    throw new ApiError(httpStatus.BAD_REQUEST, DeliveryMessages.FUTURE_TIME);
  }
};

// Delivery staff only see their own deliveries, branch staff those of shipments in
// their branch, owner and admin everything.
const getDeliveryScope = async (actor: Actor): Promise<Prisma.DeliveryWhereInput> => {
  if (actor.role === UserRole.DELIVERY_STAFF) return { assignedToId: actor.id };
  if (actor.role === UserRole.BRANCH_STAFF) return { shipment: await getActorScope(actor) };
  return {};
};

const findAccessibleDelivery = async (
  tx: Prisma.TransactionClient,
  id: string,
  actor: Actor,
) => {
  const scope = await getDeliveryScope(actor);

  const delivery = await tx.delivery.findFirst({
    where: { AND: [{ id }, scope] },
    include: {
      shipment: {
        select: {
          id: true,
          trackingNumber: true,
          status: true,
          recordStatus: true,
          currentBranchId: true,
        },
      },
    },
  });

  if (!delivery) {
    throw new ApiError(httpStatus.NOT_FOUND, DeliveryMessages.NOT_FOUND);
  }

  return delivery;
};

// Must be an active user with the DELIVERY_STAFF role
const assertDriver = async (tx: Prisma.TransactionClient, userId: string) => {
  const user = await tx.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true, isActive: true },
  });

  if (!user) {
    throw new ApiError(httpStatus.NOT_FOUND, DeliveryMessages.ASSIGNEE_NOT_FOUND);
  }

  if (user.role !== UserRole.DELIVERY_STAFF || !user.isActive) {
    throw new ApiError(httpStatus.BAD_REQUEST, DeliveryMessages.ASSIGNEE_INVALID);
  }

  return user;
};

const generateDeliveryNumber = async (tx: Prisma.TransactionClient) => {
  const sequence = await tx.sequence.upsert({
    where: { key: DELIVERY_SEQUENCE_KEY },
    update: { lastValue: { increment: 1 } },
    create: { key: DELIVERY_SEQUENCE_KEY, lastValue: 1 },
  });

  return `DEL-${String(sequence.lastValue).padStart(6, "0")}`;
};

// Moves the shipment through the shared status rules and writes its tracking event
const moveShipmentStatus = async (
  tx: Prisma.TransactionClient,
  shipment: { id: string; status: ShipmentStatus; currentBranchId: string | null },
  target: ShipmentStatus,
  event: {
    actorId: string;
    eventTime: Date;
    publicNote?: string | null;
    notes?: string | null;
    location?: string | null;
  },
) => {
  const history = await tx.shipmentEvent.findMany({
    where: { shipmentId: shipment.id },
    select: { status: true },
  });

  assertStatusTransition(
    shipment.status,
    target,
    getReachedFlowIndex(history.map((item) => item.status)),
  );

  await tx.shipmentEvent.create({
    data: {
      shipmentId: shipment.id,
      status: target,
      branchId: shipment.currentBranchId,
      location: event.location ?? null,
      notes: event.notes ?? null,
      publicNote: event.publicNote ?? null,
      isPublic: true,
      eventTime: event.eventTime,
      createdById: event.actorId,
    },
  });

  await tx.shipment.update({
    where: { id: shipment.id },
    data: {
      status: target,
      ...(target === ShipmentStatus.DELIVERED ? { deliveredAt: event.eventTime } : {}),
    },
  });
};

// ===============================
// CREATE (assign a delivery)
// ===============================

const createDelivery = async (payload: TCreateDeliveryPayload, actor: Actor) => {
  const shipmentScope = await getActorScope(actor);

  return prisma.$transaction(async (tx) => {
    const shipment = await tx.shipment.findFirst({
      where: { AND: [{ id: payload.shipmentId }, shipmentScope] },
      select: {
        id: true,
        trackingNumber: true,
        status: true,
        recordStatus: true,
        deliveryAddress: true,
      },
    });

    if (!shipment) {
      throw new ApiError(httpStatus.NOT_FOUND, DeliveryMessages.SHIPMENT_NOT_FOUND);
    }

    if (
      shipment.recordStatus !== ShipmentRecordStatus.BOOKED &&
      shipment.recordStatus !== ShipmentRecordStatus.CONFIRMED
    ) {
      throw new ApiError(httpStatus.BAD_REQUEST, DeliveryMessages.NOT_BOOKED);
    }

    if (!DELIVERY_ALLOWED_SHIPMENT_STATUSES.includes(shipment.status)) {
      throw new ApiError(httpStatus.BAD_REQUEST, DeliveryMessages.SHIPMENT_STATUS_BLOCKED);
    }

    const open = await tx.delivery.findFirst({
      where: { shipmentId: shipment.id, status: { in: OPEN_DELIVERY_STATUSES } },
      select: { id: true },
    });

    if (open) {
      throw new ApiError(httpStatus.CONFLICT, DeliveryMessages.ALREADY_OPEN);
    }

    if (payload.assignedToId) {
      await assertDriver(tx, payload.assignedToId);
    }

    const deliveryNumber = await generateDeliveryNumber(tx);

    const delivery = await tx.delivery.create({
      data: {
        deliveryNumber,
        shipmentId: shipment.id,
        assignedToId: payload.assignedToId ?? null,
        partnerName: toNullable(payload.partnerName),
        vehicle: toNullable(payload.vehicle),
        plannedDate: payload.plannedDate ? new Date(payload.plannedDate) : null,
        notes: toNullable(payload.notes),
        status: DeliveryStatus.ASSIGNED,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "CREATE",
        entity: "Delivery",
        entityId: delivery.id,
        newData: {
          deliveryNumber,
          shipmentId: shipment.id,
          trackingNumber: shipment.trackingNumber,
          assignedToId: delivery.assignedToId,
          partnerName: delivery.partnerName,
        },
      },
    });

    return tx.delivery.findUniqueOrThrow({ where: { id: delivery.id }, include: detailInclude });
  });
};

// ===============================
// GET ALL (pagination pattern)
// ===============================

const getAllDeliveries = async (
  params: {
    searchTerm?: string;
    shipmentId?: string;
    status?: DeliveryStatus;
    assignedToId?: string;
    from?: string;
    to?: string;
  },
  options: IPaginationOptions,
  actor: Actor,
) => {
  const { limit, page, skip, sortBy, sortOrder } =
    paginationHelper.calculatePagination(options);

  const { searchTerm, shipmentId, status, assignedToId, from, to } = params;

  const scope = await getDeliveryScope(actor);

  const conditions: Prisma.DeliveryWhereInput[] = [scope];

  if (searchTerm) {
    const contains = { contains: searchTerm, mode: "insensitive" as const };

    conditions.push({
      OR: [
        { deliveryNumber: contains },
        { partnerName: contains },
        { vehicle: contains },
        { recipientName: contains },
        { shipment: { trackingNumber: contains } },
        { shipment: { deliveryAddress: contains } },
        { shipment: { receiver: { name: contains } } },
        { assignedTo: { name: contains } },
      ],
    });
  }

  conditions.push({
    ...(shipmentId && { shipmentId }),
    ...(status && { status }),
    ...(assignedToId && { assignedToId }),
    ...((from || to) && {
      plannedDate: {
        ...(from && { gte: new Date(from) }),
        ...(to && { lte: new Date(to) }),
      },
    }),
  });

  const where: Prisma.DeliveryWhereInput = { AND: conditions };

  const orderBy =
    sortBy && sortOrder && DELIVERY_SORTABLE_FIELDS.includes(sortBy)
      ? { [sortBy]: sortOrder }
      : { createdAt: "desc" as const };

  const [data, total] = await Promise.all([
    prisma.delivery.findMany({ where, skip, take: limit, orderBy, include: listInclude }),
    prisma.delivery.count({ where }),
  ]);

  return {
    meta: { page, limit, total },
    data,
  };
};

// ===============================
// SUMMARY (counts per status, for the dashboard cards)
// ===============================

const getDeliverySummary = async (actor: Actor) => {
  const scope = await getDeliveryScope(actor);

  const groups = await prisma.delivery.groupBy({
    by: ["status"],
    where: scope,
    _count: { _all: true },
  });

  const byStatus = Object.values(DeliveryStatus).reduce(
    (acc, status) => ({ ...acc, [status]: 0 }),
    {} as Record<DeliveryStatus, number>,
  );

  for (const group of groups) {
    byStatus[group.status] = group._count._all;
  }

  const total = Object.values(byStatus).reduce((sum, count) => sum + count, 0);

  return { total, byStatus };
};

// ===============================
// DRIVERS (active delivery staff, for the assign dropdown)
// ===============================

const getDrivers = async (params: { searchTerm?: string }) => {
  const { searchTerm } = params;

  return prisma.user.findMany({
    where: {
      role: UserRole.DELIVERY_STAFF,
      isActive: true,
      ...(searchTerm
        ? {
            OR: [
              { name: { contains: searchTerm, mode: "insensitive" as const } },
              { phone: { contains: searchTerm, mode: "insensitive" as const } },
            ],
          }
        : {}),
    },
    select: { id: true, name: true, phone: true, branchId: true },
    orderBy: { name: "asc" },
    take: 100,
  });
};

// ===============================
// GET BY ID
// ===============================

const getDeliveryById = async (id: string, actor: Actor) => {
  const scope = await getDeliveryScope(actor);

  const delivery = await prisma.delivery.findFirst({
    where: { AND: [{ id }, scope] },
    include: detailInclude,
  });

  if (!delivery) {
    throw new ApiError(httpStatus.NOT_FOUND, DeliveryMessages.NOT_FOUND);
  }

  return delivery;
};

// ===============================
// UPDATE (driver, partner, vehicle, planned date, notes)
// ===============================

const updateDelivery = async (
  id: string,
  payload: TUpdateDeliveryPayload,
  actor: Actor,
) => {
  return prisma.$transaction(async (tx) => {
    const old = await findAccessibleDelivery(tx, id, actor);

    if (old.status !== DeliveryStatus.ASSIGNED && old.status !== DeliveryStatus.FAILED) {
      throw new ApiError(httpStatus.BAD_REQUEST, DeliveryMessages.ONLY_EDITABLE);
    }

    const data: Record<string, unknown> = {};

    for (const key of DELIVERY_UPDATABLE_FIELDS) {
      const value = (payload as Record<string, unknown>)[key];
      if (value === undefined) continue;

      if (value === null) {
        data[key] = null;
      } else if (typeof value === "string") {
        data[key] =
          key === "plannedDate"
            ? new Date(value)
            : DELIVERY_NULLABLE_FIELDS.includes(key)
              ? toNullable(value)
              : value.trim();
      } else {
        data[key] = value;
      }
    }

    // someone (staff or partner) must stay responsible for the delivery
    const nextAssignee = "assignedToId" in data ? data.assignedToId : old.assignedToId;
    const nextPartner = "partnerName" in data ? data.partnerName : old.partnerName;

    if (!nextAssignee && !nextPartner) {
      throw new ApiError(httpStatus.BAD_REQUEST, DeliveryMessages.ASSIGNEE_REQUIRED);
    }

    if (typeof data.assignedToId === "string" && data.assignedToId !== old.assignedToId) {
      await assertDriver(tx, data.assignedToId);
    }

    const updated = await tx.delivery.update({
      where: { id },
      data: data as Prisma.DeliveryUncheckedUpdateInput,
      include: detailInclude,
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
        entity: "Delivery",
        entityId: id,
        oldData: JSON.parse(JSON.stringify(oldData)) as Prisma.InputJsonValue,
        newData: JSON.parse(JSON.stringify(data)) as Prisma.InputJsonValue,
      },
    });

    return updated;
  });
};

// ===============================
// START (out for delivery). Also used to try again after a failed attempt.
// ===============================

const startDelivery = async (id: string, actor: Actor) => {
  return prisma.$transaction(async (tx) => {
    const delivery = await findAccessibleDelivery(tx, id, actor);

    if (
      delivery.status !== DeliveryStatus.ASSIGNED &&
      delivery.status !== DeliveryStatus.FAILED
    ) {
      throw new ApiError(httpStatus.BAD_REQUEST, DeliveryMessages.ONLY_ASSIGNED_START);
    }

    await tx.delivery.update({
      where: { id },
      data: { status: DeliveryStatus.OUT_FOR_DELIVERY },
    });

    // the shipment may already be out for delivery (first try was started elsewhere)
    if (delivery.shipment.status !== ShipmentStatus.OUT_FOR_DELIVERY) {
      await moveShipmentStatus(tx, delivery.shipment, ShipmentStatus.OUT_FOR_DELIVERY, {
        actorId: actor.id,
        eventTime: new Date(),
        publicNote: "Out for delivery",
      });
    }

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "START",
        entity: "Delivery",
        entityId: id,
        oldData: { status: delivery.status },
        newData: { status: DeliveryStatus.OUT_FOR_DELIVERY },
      },
    });

    return tx.delivery.findUniqueOrThrow({ where: { id }, include: detailInclude });
  });
};

// ===============================
// RECORD ATTEMPT
// SUCCESS: delivery DELIVERED + proof saved, shipment DELIVERED
// FAILED: delivery FAILED (can be started again), shipment FAILED_DELIVERY
// ===============================

const recordAttempt = async (
  id: string,
  payload: TDeliveryAttemptPayload,
  actor: Actor,
) => {
  const attemptedAt = payload.attemptedAt ? new Date(payload.attemptedAt) : new Date();
  assertNotFuture(attemptedAt);

  return prisma.$transaction(async (tx) => {
    const delivery = await findAccessibleDelivery(tx, id, actor);

    if (delivery.status !== DeliveryStatus.OUT_FOR_DELIVERY) {
      throw new ApiError(httpStatus.BAD_REQUEST, DeliveryMessages.ONLY_OUT_ATTEMPT);
    }

    const attemptNumber = (await tx.deliveryAttempt.count({ where: { deliveryId: id } })) + 1;
    const success = payload.status === AttemptStatus.SUCCESS;

    const recipientName = toNullable(payload.recipientName);
    const signatureUrl = toNullable(payload.signatureUrl);
    const photoUrl = toNullable(payload.photoUrl);
    const notes = toNullable(payload.notes);
    const failureReason = toNullable(payload.failureReason);

    await tx.deliveryAttempt.create({
      data: {
        deliveryId: id,
        attemptNumber,
        status: payload.status,
        failureReason: success ? null : failureReason,
        recipientName,
        signatureUrl,
        photoUrl,
        latitude: payload.latitude ?? null,
        longitude: payload.longitude ?? null,
        notes,
        attemptedAt,
        attemptedById: actor.id,
      },
    });

    if (success) {
      await tx.delivery.update({
        where: { id },
        data: {
          status: DeliveryStatus.DELIVERED,
          completedAt: attemptedAt,
          recipientName,
          signatureUrl,
          photoUrl,
          latitude: payload.latitude ?? null,
          longitude: payload.longitude ?? null,
          ...(notes ? { notes } : {}),
        },
      });

      await moveShipmentStatus(tx, delivery.shipment, ShipmentStatus.DELIVERED, {
        actorId: actor.id,
        eventTime: attemptedAt,
        publicNote: "Delivered to receiver",
        notes: recipientName ? `Received by ${recipientName}` : null,
      });
    } else {
      await tx.delivery.update({
        where: { id },
        data: { status: DeliveryStatus.FAILED },
      });

      await moveShipmentStatus(tx, delivery.shipment, ShipmentStatus.FAILED_DELIVERY, {
        actorId: actor.id,
        eventTime: attemptedAt,
        publicNote: "Delivery attempt failed",
        notes: `Attempt ${attemptNumber}: ${failureReason}`,
      });
    }

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: success ? "DELIVERED" : "DELIVERY_FAILED",
        entity: "Delivery",
        entityId: id,
        oldData: { status: delivery.status },
        newData: { status: success ? DeliveryStatus.DELIVERED : DeliveryStatus.FAILED, attemptNumber },
        reason: success ? null : failureReason,
      },
    });

    return tx.delivery.findUniqueOrThrow({ where: { id }, include: detailInclude });
  });
};

// ===============================
// CANCEL (the shipment status is left as it is; a staff-only note is added)
// ===============================

const cancelDelivery = async (
  id: string,
  payload: TCancelDeliveryPayload,
  actor: Actor,
) => {
  return prisma.$transaction(async (tx) => {
    const delivery = await findAccessibleDelivery(tx, id, actor);

    if (!OPEN_DELIVERY_STATUSES.includes(delivery.status)) {
      throw new ApiError(httpStatus.BAD_REQUEST, DeliveryMessages.ONLY_OPEN_CANCEL);
    }

    const reason = payload.reason.trim();

    await tx.delivery.update({
      where: { id },
      data: {
        status: DeliveryStatus.CANCELLED,
        notes: [delivery.notes, `Cancelled: ${reason}`].filter(Boolean).join(" | "),
      },
    });

    await tx.shipmentEvent.create({
      data: {
        shipmentId: delivery.shipmentId,
        status: delivery.shipment.status,
        branchId: delivery.shipment.currentBranchId,
        notes: `Delivery ${delivery.deliveryNumber} cancelled: ${reason}`,
        isPublic: false,
        createdById: actor.id,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "CANCEL",
        entity: "Delivery",
        entityId: id,
        oldData: { status: delivery.status },
        newData: { status: DeliveryStatus.CANCELLED },
        reason,
      },
    });

    return tx.delivery.findUniqueOrThrow({ where: { id }, include: detailInclude });
  });
};

// ===============================
// DELETE (assigned or cancelled, and never attempted)
// ===============================

const deleteDelivery = async (id: string, actor: Actor) => {
  return prisma.$transaction(async (tx) => {
    const delivery = await findAccessibleDelivery(tx, id, actor);

    const attempts = await tx.deliveryAttempt.count({ where: { deliveryId: id } });

    if (
      attempts > 0 ||
      (delivery.status !== DeliveryStatus.ASSIGNED && delivery.status !== DeliveryStatus.CANCELLED)
    ) {
      throw new ApiError(httpStatus.CONFLICT, DeliveryMessages.ONLY_DELETABLE);
    }

    await tx.delivery.delete({ where: { id } });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "DELETE",
        entity: "Delivery",
        entityId: id,
        oldData: {
          deliveryNumber: delivery.deliveryNumber,
          shipmentId: delivery.shipmentId,
          status: delivery.status,
        },
      },
    });

    return { id, message: DeliveryMessages.DELETED };
  });
};

export const DeliveryServices = {
  createDelivery,
  getAllDeliveries,
  getDeliverySummary,
  getDrivers,
  getDeliveryById,
  updateDelivery,
  startDelivery,
  recordAttempt,
  cancelDelivery,
  deleteDelivery,
};
