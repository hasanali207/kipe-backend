import {
  Prisma,
  ShipmentRecordStatus,
  ShipmentStatus,
  TransferStatus,
  UserRole,
} from "@prisma/client";
import httpStatus from "http-status";
import { paginationHelper } from "../../../helpers/paginationHelper";
import prisma from "../../../shared/prisma";
import ApiError from "../../errors/ApiErrors";
import { IPaginationOptions } from "../../interfaces/pagination";
import { FLOW_STATUSES } from "../shipment/shipment.constant";
import { Actor, getActorScope } from "../shipment/shipment.helpers";
import {
  TRANSFER_BLOCKED_STATUSES,
  TRANSFER_NULLABLE_FIELDS,
  TRANSFER_SORTABLE_FIELDS,
  TRANSFER_UPDATABLE_FIELDS,
  TransferMessages,
} from "./shipmentTransfer.constant";
import {
  TCancelTransferPayload,
  TCreateTransferPayload,
  TReceiveTransferPayload,
  TUpdateTransferPayload,
} from "./shipmentTransfer.validation";

// ===============================
// SHARED SELECTS
// ===============================

const branchSelect = { select: { id: true, code: true, name: true, city: true } };
const userSelect = { select: { id: true, name: true } };

const listInclude = {
  shipment: {
    select: {
      id: true,
      trackingNumber: true,
      status: true,
      recordStatus: true,
      packageCount: true,
      totalWeight: true,
      originCity: true,
      destinationCity: true,
      destinationBranchId: true,
      currentBranchId: true,
    },
  },
  fromBranch: branchSelect,
  toBranch: branchSelect,
  dispatchedBy: userSelect,
  receivedBy: userSelect,
} satisfies Prisma.ShipmentTransferInclude;

// ===============================
// SMALL HELPERS
// ===============================

const toNullable = (value?: string | null) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

const assertNotFuture = (date: Date) => {
  if (date.getTime() > Date.now() + 5 * 60 * 1000) {
    throw new ApiError(httpStatus.BAD_REQUEST, TransferMessages.FUTURE_TIME);
  }
};

// Branch staff belong to one branch; everyone else returns null
const getUserBranchId = async (actor: Actor) => {
  if (actor.role !== UserRole.BRANCH_STAFF) return null;

  const user = await prisma.user.findUnique({
    where: { id: actor.id },
    select: { branchId: true },
  });

  return user?.branchId ?? null;
};

// Branch staff only see transfers leaving from / coming to their branch (or ones they sent)
const getTransferScope = async (
  actor: Actor,
): Promise<Prisma.ShipmentTransferWhereInput> => {
  if (actor.role !== UserRole.BRANCH_STAFF) return {};

  const branchId = await getUserBranchId(actor);

  if (!branchId) return { dispatchedById: actor.id };

  return {
    OR: [{ fromBranchId: branchId }, { toBranchId: branchId }, { dispatchedById: actor.id }],
  };
};

const assertBranch = async (tx: Prisma.TransactionClient, id: string) => {
  const branch = await tx.branch.findUnique({
    where: { id },
    select: { id: true, name: true, city: true, isActive: true },
  });

  if (!branch) {
    throw new ApiError(httpStatus.NOT_FOUND, TransferMessages.BRANCH_NOT_FOUND);
  }

  if (!branch.isActive) {
    throw new ApiError(httpStatus.BAD_REQUEST, TransferMessages.BRANCH_INACTIVE);
  }

  return branch;
};

const findAccessibleTransfer = async (
  tx: Prisma.TransactionClient,
  id: string,
  actor: Actor,
) => {
  const scope = await getTransferScope(actor);

  const transfer = await tx.shipmentTransfer.findFirst({
    where: { AND: [{ id }, scope] },
    include: {
      shipment: {
        select: {
          id: true,
          trackingNumber: true,
          status: true,
          recordStatus: true,
          destinationBranchId: true,
          currentBranchId: true,
        },
      },
      fromBranch: { select: { id: true, name: true, city: true } },
      toBranch: { select: { id: true, name: true, city: true } },
    },
  });

  if (!transfer) {
    throw new ApiError(httpStatus.NOT_FOUND, TransferMessages.NOT_FOUND);
  }

  return transfer;
};

// ===============================
// CREATE (dispatch a shipment to another branch)
// - the shipment moves to DISPATCHED (if it was earlier in the flow)
// - package storage locations are cleared (the packages left the branch)
// - currentBranchId stays at the sending branch until the transfer is received
// ===============================

const createTransfer = async (payload: TCreateTransferPayload, actor: Actor) => {
  const dispatchedAt = payload.dispatchedAt ? new Date(payload.dispatchedAt) : new Date();
  assertNotFuture(dispatchedAt);

  const shipmentScope = await getActorScope(actor);
  const userBranchId = await getUserBranchId(actor);

  return prisma.$transaction(async (tx) => {
    const shipment = await tx.shipment.findFirst({
      where: { AND: [{ id: payload.shipmentId }, shipmentScope] },
      select: {
        id: true,
        trackingNumber: true,
        status: true,
        recordStatus: true,
        currentBranchId: true,
      },
    });

    if (!shipment) {
      throw new ApiError(httpStatus.NOT_FOUND, TransferMessages.SHIPMENT_NOT_FOUND);
    }

    if (
      shipment.recordStatus !== ShipmentRecordStatus.BOOKED &&
      shipment.recordStatus !== ShipmentRecordStatus.CONFIRMED
    ) {
      throw new ApiError(httpStatus.BAD_REQUEST, TransferMessages.NOT_BOOKED);
    }

    if (TRANSFER_BLOCKED_STATUSES.includes(shipment.status)) {
      throw new ApiError(httpStatus.BAD_REQUEST, TransferMessages.STATUS_BLOCKED);
    }

    const open = await tx.shipmentTransfer.findFirst({
      where: { shipmentId: shipment.id, status: TransferStatus.DISPATCHED },
      select: { id: true },
    });

    if (open) {
      throw new ApiError(httpStatus.CONFLICT, TransferMessages.ALREADY_OPEN);
    }

    const fromBranchId = payload.fromBranchId ?? shipment.currentBranchId;

    if (!fromBranchId) {
      throw new ApiError(httpStatus.BAD_REQUEST, TransferMessages.NO_CURRENT_BRANCH);
    }

    if (shipment.currentBranchId && fromBranchId !== shipment.currentBranchId) {
      throw new ApiError(httpStatus.BAD_REQUEST, TransferMessages.WRONG_FROM_BRANCH);
    }

    if (actor.role === UserRole.BRANCH_STAFF && userBranchId !== fromBranchId) {
      throw new ApiError(httpStatus.FORBIDDEN, TransferMessages.NOT_YOUR_BRANCH_DISPATCH);
    }

    if (fromBranchId === payload.toBranchId) {
      throw new ApiError(httpStatus.BAD_REQUEST, TransferMessages.SAME_BRANCH);
    }

    const fromBranch = await assertBranch(tx, fromBranchId);
    const toBranch = await assertBranch(tx, payload.toBranchId);

    const reference = toNullable(payload.reference);

    const transfer = await tx.shipmentTransfer.create({
      data: {
        shipmentId: shipment.id,
        fromBranchId: fromBranch.id,
        toBranchId: toBranch.id,
        status: TransferStatus.DISPATCHED,
        reference,
        notes: toNullable(payload.notes),
        dispatchedAt,
        dispatchedById: actor.id,
      },
    });

    // forward-only: only move to DISPATCHED when the shipment was earlier in the flow
    const currentIndex = FLOW_STATUSES.indexOf(shipment.status);
    const dispatchIndex = FLOW_STATUSES.indexOf(ShipmentStatus.DISPATCHED);
    const newStatus =
      currentIndex !== -1 && currentIndex < dispatchIndex
        ? ShipmentStatus.DISPATCHED
        : shipment.status;

    await tx.shipment.update({
      where: { id: shipment.id },
      data: {
        status: newStatus,
        currentBranchId: shipment.currentBranchId ?? fromBranch.id,
      },
    });

    await tx.shipmentEvent.create({
      data: {
        shipmentId: shipment.id,
        status: newStatus,
        branchId: fromBranch.id,
        location: `Dispatched to ${toBranch.name}`,
        notes: reference ? `Transfer reference: ${reference}` : null,
        publicNote: `Dispatched to ${toBranch.city}`,
        isPublic: true,
        eventTime: dispatchedAt,
        createdById: actor.id,
      },
    });

    // the packages left the branch, so they are no longer on a shelf there
    await tx.package.updateMany({
      where: { shipmentId: shipment.id },
      data: { locationId: null },
    });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "DISPATCH",
        entity: "ShipmentTransfer",
        entityId: transfer.id,
        newData: {
          shipmentId: shipment.id,
          trackingNumber: shipment.trackingNumber,
          fromBranchId: fromBranch.id,
          toBranchId: toBranch.id,
          reference,
        },
      },
    });

    return tx.shipmentTransfer.findUniqueOrThrow({
      where: { id: transfer.id },
      include: listInclude,
    });
  });
};

// ===============================
// GET ALL (pagination pattern)
// ===============================

const getAllTransfers = async (
  params: {
    searchTerm?: string;
    shipmentId?: string;
    fromBranchId?: string;
    toBranchId?: string;
    status?: TransferStatus;
    direction?: string;
    from?: string;
    to?: string;
  },
  options: IPaginationOptions,
  actor: Actor,
) => {
  const { limit, page, skip, sortBy, sortOrder } =
    paginationHelper.calculatePagination(options);

  const { searchTerm, shipmentId, fromBranchId, toBranchId, status, direction, from, to } = params;

  const scope = await getTransferScope(actor);
  const userBranchId = await getUserBranchId(actor);

  const conditions: Prisma.ShipmentTransferWhereInput[] = [scope];

  if (searchTerm) {
    const contains = { contains: searchTerm, mode: "insensitive" as const };

    conditions.push({
      OR: [
        { reference: contains },
        { notes: contains },
        { shipment: { trackingNumber: contains } },
        { fromBranch: { name: contains } },
        { toBranch: { name: contains } },
      ],
    });
  }

  conditions.push({
    ...(shipmentId && { shipmentId }),
    ...(fromBranchId && { fromBranchId }),
    ...(toBranchId && { toBranchId }),
    ...(status && { status }),
    // incoming / outgoing is relative to the branch of the signed-in branch staff
    ...(direction === "incoming" && userBranchId ? { toBranchId: userBranchId } : {}),
    ...(direction === "outgoing" && userBranchId ? { fromBranchId: userBranchId } : {}),
    ...((from || to) && {
      dispatchedAt: {
        ...(from && { gte: new Date(from) }),
        ...(to && { lte: new Date(to) }),
      },
    }),
  });

  const where: Prisma.ShipmentTransferWhereInput = { AND: conditions };

  const orderBy =
    sortBy && sortOrder && TRANSFER_SORTABLE_FIELDS.includes(sortBy)
      ? { [sortBy]: sortOrder }
      : { dispatchedAt: "desc" as const };

  const [data, total] = await Promise.all([
    prisma.shipmentTransfer.findMany({ where, skip, take: limit, orderBy, include: listInclude }),
    prisma.shipmentTransfer.count({ where }),
  ]);

  return {
    meta: { page, limit, total },
    data,
  };
};

// ===============================
// GET BY ID
// ===============================

const getTransferById = async (id: string, actor: Actor) => {
  const scope = await getTransferScope(actor);

  const transfer = await prisma.shipmentTransfer.findFirst({
    where: { AND: [{ id }, scope] },
    include: listInclude,
  });

  if (!transfer) {
    throw new ApiError(httpStatus.NOT_FOUND, TransferMessages.NOT_FOUND);
  }

  return transfer;
};

// ===============================
// UPDATE (reference and notes, while the transfer is on the way)
// ===============================

const updateTransfer = async (
  id: string,
  payload: TUpdateTransferPayload,
  actor: Actor,
) => {
  return prisma.$transaction(async (tx) => {
    const old = await findAccessibleTransfer(tx, id, actor);

    if (old.status !== TransferStatus.DISPATCHED) {
      throw new ApiError(httpStatus.BAD_REQUEST, TransferMessages.ONLY_ON_THE_WAY);
    }

    const data: Record<string, unknown> = {};

    for (const key of TRANSFER_UPDATABLE_FIELDS) {
      const value = (payload as Record<string, unknown>)[key];
      if (value === undefined) continue;

      data[key] =
        typeof value === "string" && TRANSFER_NULLABLE_FIELDS.includes(key)
          ? toNullable(value)
          : value;
    }

    const updated = await tx.shipmentTransfer.update({
      where: { id },
      data: data as Prisma.ShipmentTransferUncheckedUpdateInput,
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
        entity: "ShipmentTransfer",
        entityId: id,
        oldData: oldData as Prisma.InputJsonValue,
        newData: data as Prisma.InputJsonValue,
      },
    });

    return updated;
  });
};

// ===============================
// RECEIVE (the receiving branch confirms arrival)
// - currentBranchId becomes the receiving branch
// - final destination branch -> ARRIVED_AT_DESTINATION, a hub on the way -> IN_TRANSIT
//   (the status never moves backwards)
// ===============================

const receiveTransfer = async (
  id: string,
  payload: TReceiveTransferPayload,
  actor: Actor,
) => {
  const receivedAt = payload.receivedAt ? new Date(payload.receivedAt) : new Date();
  assertNotFuture(receivedAt);

  const userBranchId = await getUserBranchId(actor);

  return prisma.$transaction(async (tx) => {
    const transfer = await findAccessibleTransfer(tx, id, actor);

    if (transfer.status !== TransferStatus.DISPATCHED) {
      throw new ApiError(httpStatus.BAD_REQUEST, TransferMessages.ONLY_ON_THE_WAY);
    }

    if (actor.role === UserRole.BRANCH_STAFF && userBranchId !== transfer.toBranchId) {
      throw new ApiError(httpStatus.FORBIDDEN, TransferMessages.NOT_YOUR_BRANCH_RECEIVE);
    }

    if (receivedAt.getTime() < transfer.dispatchedAt.getTime()) {
      throw new ApiError(httpStatus.BAD_REQUEST, "Received time cannot be before the dispatch time");
    }

    const atFinalDestination = transfer.toBranchId === transfer.shipment.destinationBranchId;
    const target = atFinalDestination
      ? ShipmentStatus.ARRIVED_AT_DESTINATION
      : ShipmentStatus.IN_TRANSIT;

    const currentIndex = FLOW_STATUSES.indexOf(transfer.shipment.status);
    const targetIndex = FLOW_STATUSES.indexOf(target);

    // exception statuses (delayed, damaged...) are kept: staff change them by hand
    const newStatus =
      currentIndex !== -1 && targetIndex > currentIndex ? target : transfer.shipment.status;

    await tx.shipmentTransfer.update({
      where: { id },
      data: {
        status: TransferStatus.RECEIVED,
        receivedAt,
        receivedById: actor.id,
        ...(payload.notes?.trim()
          ? {
              notes: [transfer.notes, `Received: ${payload.notes.trim()}`]
                .filter(Boolean)
                .join(" | "),
            }
          : {}),
      },
    });

    await tx.shipment.update({
      where: { id: transfer.shipmentId },
      data: { status: newStatus, currentBranchId: transfer.toBranchId },
    });

    await tx.shipmentEvent.create({
      data: {
        shipmentId: transfer.shipmentId,
        status: newStatus,
        branchId: transfer.toBranchId,
        location: transfer.toBranch.name,
        notes: toNullable(payload.notes),
        publicNote: atFinalDestination
          ? "Arrived at destination"
          : `Arrived at ${transfer.toBranch.name}`,
        isPublic: transfer.shipment.recordStatus !== ShipmentRecordStatus.CANCELLED,
        eventTime: receivedAt,
        createdById: actor.id,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "RECEIVE",
        entity: "ShipmentTransfer",
        entityId: id,
        oldData: { status: transfer.status },
        newData: { status: TransferStatus.RECEIVED, shipmentStatus: newStatus },
      },
    });

    return tx.shipmentTransfer.findUniqueOrThrow({ where: { id }, include: listInclude });
  });
};

// ===============================
// CANCEL (sent by mistake). The shipment status is left as it is;
// a staff-only note is added to its history.
// ===============================

const cancelTransfer = async (
  id: string,
  payload: TCancelTransferPayload,
  actor: Actor,
) => {
  const userBranchId = await getUserBranchId(actor);

  return prisma.$transaction(async (tx) => {
    const transfer = await findAccessibleTransfer(tx, id, actor);

    if (transfer.status !== TransferStatus.DISPATCHED) {
      throw new ApiError(httpStatus.BAD_REQUEST, TransferMessages.ONLY_ON_THE_WAY);
    }

    if (actor.role === UserRole.BRANCH_STAFF && userBranchId !== transfer.fromBranchId) {
      throw new ApiError(httpStatus.FORBIDDEN, TransferMessages.NOT_YOUR_BRANCH_CANCEL);
    }

    const reason = payload.reason.trim();

    await tx.shipmentTransfer.update({
      where: { id },
      data: {
        status: TransferStatus.CANCELLED,
        notes: [transfer.notes, `Cancelled: ${reason}`].filter(Boolean).join(" | "),
      },
    });

    await tx.shipmentEvent.create({
      data: {
        shipmentId: transfer.shipmentId,
        status: transfer.shipment.status,
        branchId: transfer.fromBranchId,
        notes: `Transfer to ${transfer.toBranch.name} cancelled: ${reason}`,
        isPublic: false,
        createdById: actor.id,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "CANCEL",
        entity: "ShipmentTransfer",
        entityId: id,
        oldData: { status: transfer.status },
        newData: { status: TransferStatus.CANCELLED },
        reason,
      },
    });

    return tx.shipmentTransfer.findUniqueOrThrow({ where: { id }, include: listInclude });
  });
};

// ===============================
// DELETE (cancelled transfers only, owner / admin)
// ===============================

const deleteTransfer = async (id: string, actor: Actor) => {
  return prisma.$transaction(async (tx) => {
    const transfer = await findAccessibleTransfer(tx, id, actor);

    if (transfer.status !== TransferStatus.CANCELLED) {
      throw new ApiError(httpStatus.BAD_REQUEST, TransferMessages.ONLY_CANCELLED_DELETE);
    }

    await tx.shipmentTransfer.delete({ where: { id } });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "DELETE",
        entity: "ShipmentTransfer",
        entityId: id,
        oldData: {
          shipmentId: transfer.shipmentId,
          fromBranchId: transfer.fromBranchId,
          toBranchId: transfer.toBranchId,
          status: transfer.status,
        },
      },
    });

    return { id, message: TransferMessages.DELETED };
  });
};

export const ShipmentTransferServices = {
  createTransfer,
  getAllTransfers,
  getTransferById,
  updateTransfer,
  receiveTransfer,
  cancelTransfer,
  deleteTransfer,
};
