import {
  Prisma,
  ShipmentRecordStatus,
  ShipmentStatus,
  UserRole,
} from "@prisma/client";
import httpStatus from "http-status";
import prisma from "../../../shared/prisma";
import ApiError from "../../errors/ApiErrors";
import { FLOW_STATUSES, TERMINAL_STATUSES } from "./shipment.constant";

export type Actor = { id: string; role: UserRole };

const label = (status: ShipmentStatus) =>
  status.replaceAll("_", " ").toLowerCase();

// Matches no row at all (a customer login that is not linked to a customer yet)
const NOTHING: Prisma.ShipmentWhereInput = { id: { in: [] } };

// The Customer record a CUSTOMER login belongs to (Customer.userId), or null
export const getLinkedCustomerId = async (userId: string) => {
  const customer = await prisma.customer.findUnique({
    where: { userId },
    select: { id: true, isActive: true },
  });

  return customer?.isActive ? customer.id : null;
};

// Which shipments an actor may see:
// - owner / admin / accountant: everything
// - branch staff: their branch (or ones they created / moved through their branch)
// - delivery staff: shipments with a delivery assigned to them
// - customer: shipments they send or receive (never drafts)
export const getActorScope = async (
  actor: Actor,
): Promise<Prisma.ShipmentWhereInput> => {
  // owner / admin / accountant: every branch
  if (
    actor.role === UserRole.OWNER ||
    actor.role === UserRole.ADMIN ||
    actor.role === UserRole.ACCOUNTANT
  ) {
    return {};
  }

  if (actor.role === UserRole.DELIVERY_STAFF) {
    return { deliveries: { some: { assignedToId: actor.id } } };
  }

  if (actor.role === UserRole.CUSTOMER) {
    const customerId = await getLinkedCustomerId(actor.id);
    if (!customerId) return NOTHING;

    return {
      AND: [
        { OR: [{ senderId: customerId }, { receiverId: customerId }] },
        { recordStatus: { not: ShipmentRecordStatus.DRAFT } },
      ],
    };
  }

  if (actor.role !== UserRole.BRANCH_STAFF) return NOTHING;

  const user = await prisma.user.findUnique({
    where: { id: actor.id },
    select: { branchId: true },
  });

  if (!user?.branchId) return { createdById: actor.id };

  return {
    OR: [
      { originBranchId: user.branchId },
      { destinationBranchId: user.branchId },
      { currentBranchId: user.branchId },
      { createdById: actor.id },
      // shipments that were sent to, or received from, this branch
      {
        transfers: {
          some: {
            OR: [
              { fromBranchId: user.branchId },
              { toBranchId: user.branchId },
            ],
          },
        },
      },
    ],
  };
};

// Package count and total weight always follow the package rows (when there are any).
// The Package module calls this after every add / edit / delete.
export const recalculateShipmentTotals = async (
  tx: Prisma.TransactionClient,
  shipmentId: string,
) => {
  const aggregate = await tx.package.aggregate({
    where: { shipmentId },
    _count: { _all: true },
    _sum: { weight: true },
  });

  if (aggregate._count._all === 0) return;

  await tx.shipment.update({
    where: { id: shipmentId },
    data: {
      packageCount: aggregate._count._all,
      totalWeight: aggregate._sum.weight ?? 0,
    },
  });
};

// Highest step of the normal flow a shipment has ever reached
export const getReachedFlowIndex = (statuses: ShipmentStatus[]) =>
  statuses.reduce(
    (max, status) => Math.max(max, FLOW_STATUSES.indexOf(status)),
    0,
  );

// Rules:
// - finished shipments (delivered / cancelled / returned / lost) cannot change
// - exceptions can be set from any open status
// - the normal flow only moves forward (skipping steps is allowed)
// - after an exception the flow resumes at, or after, the furthest step reached
export const assertStatusTransition = (
  current: ShipmentStatus,
  target: ShipmentStatus,
  reachedFlowIndex: number,
) => {
  if (TERMINAL_STATUSES.includes(current)) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      `This shipment is already ${label(current)} and its status cannot change`,
    );
  }

  if (current === target) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      `The shipment is already ${label(current)}`,
    );
  }

  const targetIndex = FLOW_STATUSES.indexOf(target);

  // exception status: allowed from any open status
  if (targetIndex === -1) return;

  const currentIndex = FLOW_STATUSES.indexOf(current);

  if (currentIndex !== -1) {
    if (targetIndex < currentIndex) {
      throw new ApiError(
        httpStatus.BAD_REQUEST,
        `A shipment cannot go back from ${label(current)} to ${label(target)}`,
      );
    }
    return;
  }

  // currently in an exception status
  if (targetIndex < reachedFlowIndex) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      `The shipment already reached ${label(FLOW_STATUSES[reachedFlowIndex])}, it cannot resume at ${label(target)}`,
    );
  }
};

// ===============================
// CUSTOMER VIEW
// What a customer may see of a shipment: no internal notes, no staff names,
// only the tracking events marked public (with their public note).
// ===============================

const INTERNAL_SHIPMENT_FIELDS = [
  "internalNotes",
  "idempotencyKey",
  "createdById",
  "createdBy",
] as const;

export const toCustomerView = <T extends Record<string, any>>(shipment: T) => {
  const view: Record<string, any> = { ...shipment };

  for (const field of INTERNAL_SHIPMENT_FIELDS) delete view[field];

  if (Array.isArray(view.events)) {
    view.events = view.events
      .filter((event: any) => event.isPublic)
      .map((event: any) => ({
        id: event.id,
        status: event.status,
        location: event.location,
        publicNote: event.publicNote,
        eventTime: event.eventTime,
        branch: event.branch ? { name: event.branch.name } : null,
      }));
  }

  if (view._count?.events !== undefined && Array.isArray(view.events)) {
    view._count = { ...view._count, events: view.events.length };
  }

  return view as Omit<T, (typeof INTERNAL_SHIPMENT_FIELDS)[number]>;
};

export const viewFor = <T extends Record<string, any>>(
  actor: Actor,
  shipment: T,
) => (actor.role === UserRole.CUSTOMER ? toCustomerView(shipment) : shipment);
