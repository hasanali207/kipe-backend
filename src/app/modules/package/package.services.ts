import {
  PackageStatus,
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

import { TERMINAL_STATUSES } from "../shipment/shipment.constant";
import {
  getActorScope,
  recalculateShipmentTotals,
} from "../shipment/shipment.helpers";
import {
  PACKAGE_EDITABLE_SHIPMENT_STATUSES,
  PACKAGE_NULLABLE_FIELDS,
  PACKAGE_SORTABLE_FIELDS,
  PACKAGE_UPDATABLE_FIELDS,
  PackageMessages,
} from "./package.constant";
import {
  TCreatePackagePayload,
  TMovePackagePayload,
  TPackageExceptionPayload,
  TUpdatePackagePayload,
} from "./package.validation";

type Actor = { id: string; role: UserRole };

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
  },
};

const locationRef = {
  select: {
    id: true,
    code: true,
    description: true,
    branch: { select: { id: true, code: true, name: true } },
  },
};

const listInclude = {
  shipment: shipmentRef,
  location: locationRef,
} satisfies Prisma.PackageInclude;

const detailInclude = {
  shipment: shipmentRef,
  location: locationRef,
  exceptions: {
    orderBy: { createdAt: "desc" as const },
    include: { reportedBy: { select: { id: true, name: true } } },
  },
} satisfies Prisma.PackageInclude;

// ===============================
// SMALL HELPERS
// ===============================

const toNullable = (value?: string | null) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

type ShipmentLike = {
  status: ShipmentStatus;
  recordStatus: ShipmentRecordStatus;
};

const assertPackagesEditable = (shipment: ShipmentLike) => {
  if (
    shipment.recordStatus === ShipmentRecordStatus.CANCELLED ||
    !PACKAGE_EDITABLE_SHIPMENT_STATUSES.includes(shipment.status)
  ) {
    throw new ApiError(httpStatus.BAD_REQUEST, PackageMessages.LOCKED);
  }
};

// Location must exist, be active and (when the shipment is at a branch) belong to it
const assertLocation = async (
  tx: Prisma.TransactionClient,
  locationId: string,
  currentBranchId: string | null,
) => {
  const location = await tx.warehouseLocation.findUnique({
    where: { id: locationId },
    select: { id: true, code: true, isActive: true, branchId: true },
  });

  if (!location) {
    throw new ApiError(
      httpStatus.NOT_FOUND,
      PackageMessages.LOCATION_NOT_FOUND,
    );
  }

  if (!location.isActive) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      PackageMessages.LOCATION_INACTIVE,
    );
  }

  if (currentBranchId && location.branchId !== currentBranchId) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      PackageMessages.LOCATION_OTHER_BRANCH,
    );
  }

  return location;
};

// Branch staff only reach packages of shipments they are allowed to see
const findAccessiblePackage = async (
  tx: Prisma.TransactionClient,
  id: string,
  actor: Actor,
) => {
  const scope = await getActorScope(actor);

  const found = await tx.package.findFirst({
    where: { AND: [{ id }, { shipment: scope }] },
    include: { shipment: shipmentRef },
  });

  if (!found) {
    throw new ApiError(httpStatus.NOT_FOUND, PackageMessages.NOT_FOUND);
  }

  return found;
};

// ===============================
// CREATE (one, or several identical packages)
// ===============================

const createPackages = async (payload: TCreatePackagePayload, actor: Actor) => {
  const copies = payload.copies ?? 1;
  const scope = await getActorScope(actor);

  return prisma.$transaction(async (tx) => {
    const shipment = await tx.shipment.findFirst({
      where: { AND: [{ id: payload.shipmentId }, scope] },
      select: {
        id: true,
        trackingNumber: true,
        status: true,
        recordStatus: true,
        currentBranchId: true,
      },
    });

    if (!shipment) {
      throw new ApiError(
        httpStatus.NOT_FOUND,
        PackageMessages.SHIPMENT_NOT_FOUND,
      );
    }

    assertPackagesEditable(shipment);

    const location = payload.locationId
      ? await assertLocation(tx, payload.locationId, shipment.currentBranchId)
      : null;

    // next barcode suffix: <tracking>-NN, continuing after the highest existing one
    const existing = await tx.package.findMany({
      where: { shipmentId: shipment.id },
      select: { packageNumber: true },
    });

    const highest = existing.reduce((max, item) => {
      const suffix = Number(item.packageNumber.split("-").pop());
      return Number.isInteger(suffix) ? Math.max(max, suffix) : max;
    }, 0);

    const created = [];

    for (let index = 1; index <= copies; index++) {
      const row = await tx.package.create({
        data: {
          shipmentId: shipment.id,
          packageNumber: `${shipment.trackingNumber}-${String(highest + index).padStart(2, "0")}`,
          packageType: toNullable(payload.packageType),
          quantity: payload.quantity ?? 1,
          weight: payload.weight,
          length: payload.length ?? null,
          width: payload.width ?? null,
          height: payload.height ?? null,
          contentsDescription: toNullable(payload.contentsDescription),
          locationId: location?.id ?? null,
        },
        include: listInclude,
      });

      created.push(row);
    }

    await recalculateShipmentTotals(tx, shipment.id);

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "CREATE",
        entity: "Package",
        entityId: created[0].id,
        newData: {
          shipmentId: shipment.id,
          trackingNumber: shipment.trackingNumber,
          firstPackage: created[0].packageNumber,
          copies,
          weight: payload.weight,
        },
      },
    });

    return created;
  });
};

// ===============================
// GET ALL (pagination pattern)
// ===============================

const getAllPackages = async (
  params: {
    searchTerm?: string;
    shipmentId?: string;
    status?: PackageStatus;
    locationId?: string;
    branchId?: string;
  },
  options: IPaginationOptions,
  actor: Actor,
) => {
  const { limit, page, skip, sortBy, sortOrder } =
    paginationHelper.calculatePagination(options);

  const { searchTerm, shipmentId, status, locationId, branchId } = params;

  const scope = await getActorScope(actor);

  const conditions: Prisma.PackageWhereInput[] = [{ shipment: scope }];

  if (searchTerm) {
    const contains = { contains: searchTerm, mode: "insensitive" as const };

    conditions.push({
      OR: [
        { packageNumber: contains },
        { packageType: contains },
        { contentsDescription: contains },
        { shipment: { trackingNumber: contains } },
      ],
    });
  }

  conditions.push({
    ...(shipmentId && { shipmentId }),
    ...(status && { status }),
    ...(locationId && { locationId }),
    ...(branchId && { location: { branchId } }),
  });

  const where: Prisma.PackageWhereInput = { AND: conditions };

  const orderBy =
    sortBy && sortOrder && PACKAGE_SORTABLE_FIELDS.includes(sortBy)
      ? { [sortBy]: sortOrder }
      : { createdAt: "desc" as const };

  const [data, total] = await Promise.all([
    prisma.package.findMany({
      where,
      skip,
      take: limit,
      orderBy,
      include: listInclude,
    }),
    prisma.package.count({ where }),
  ]);

  return {
    meta: { page, limit, total },
    data,
  };
};

// ===============================
// GET BY ID
// ===============================

const getPackageById = async (id: string, actor: Actor) => {
  const scope = await getActorScope(actor);

  const found = await prisma.package.findFirst({
    where: { AND: [{ id }, { shipment: scope }] },
    include: detailInclude,
  });

  if (!found) {
    throw new ApiError(httpStatus.NOT_FOUND, PackageMessages.NOT_FOUND);
  }

  return found;
};

// ===============================
// LOOKUP (scan a package barcode)
// ===============================

const lookupPackage = async (code: string, actor: Actor) => {
  const scope = await getActorScope(actor);

  const found = await prisma.package.findFirst({
    where: {
      AND: [{ packageNumber: code.trim().toUpperCase() }, { shipment: scope }],
    },
    include: detailInclude,
  });

  if (!found) {
    throw new ApiError(httpStatus.NOT_FOUND, PackageMessages.NOT_FOUND);
  }

  return found;
};

// ===============================
// UPDATE
// ===============================

const updatePackage = async (
  id: string,
  payload: TUpdatePackagePayload,
  actor: Actor,
) => {
  return prisma.$transaction(async (tx) => {
    const old = await findAccessiblePackage(tx, id, actor);

    assertPackagesEditable(old.shipment);

    const data: Record<string, unknown> = {};

    for (const key of PACKAGE_UPDATABLE_FIELDS) {
      const value = (payload as Record<string, unknown>)[key];
      if (value === undefined) continue;

      if (value === null) {
        data[key] = null;
      } else if (typeof value === "string") {
        data[key] = PACKAGE_NULLABLE_FIELDS.includes(key)
          ? toNullable(value)
          : value.trim();
      } else {
        data[key] = value;
      }
    }

    const updated = await tx.package.update({
      where: { id },
      data: data as Prisma.PackageUncheckedUpdateInput,
      include: listInclude,
    });

    await recalculateShipmentTotals(tx, old.shipmentId);

    // Audit only the fields that were sent
    const oldData: Record<string, unknown> = {};
    for (const key of Object.keys(data)) {
      const value = (old as Record<string, unknown>)[key];
      oldData[key] = value instanceof Prisma.Decimal ? value.toString() : value;
    }

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "UPDATE",
        entity: "Package",
        entityId: id,
        oldData: JSON.parse(JSON.stringify(oldData)) as Prisma.InputJsonValue,
        newData: JSON.parse(JSON.stringify(data)) as Prisma.InputJsonValue,
      },
    });

    return updated;
  });
};

// ===============================
// MOVE (store in a location, or remove with null)
// ===============================

const movePackage = async (
  id: string,
  payload: TMovePackagePayload,
  actor: Actor,
) => {
  return prisma.$transaction(async (tx) => {
    const old = await findAccessiblePackage(tx, id, actor);

    if (
      old.shipment.recordStatus === ShipmentRecordStatus.CANCELLED ||
      TERMINAL_STATUSES.includes(old.shipment.status)
    ) {
      throw new ApiError(
        httpStatus.BAD_REQUEST,
        PackageMessages.SHIPMENT_FINISHED,
      );
    }

    const location = payload.locationId
      ? await assertLocation(
          tx,
          payload.locationId,
          old.shipment.currentBranchId,
        )
      : null;

    const updated = await tx.package.update({
      where: { id },
      data: { locationId: location?.id ?? null },
      include: listInclude,
    });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "MOVE",
        entity: "Package",
        entityId: id,
        oldData: { locationId: old.locationId },
        newData: { locationId: location?.id ?? null },
      },
    });

    return updated;
  });
};

// ===============================
// EXCEPTION (damaged / missing / repacked; NORMAL = resolved)
// Adds a hidden note to the shipment history.
// ===============================

const recordPackageException = async (
  id: string,
  payload: TPackageExceptionPayload,
  actor: Actor,
) => {
  return prisma.$transaction(async (tx) => {
    const old = await findAccessiblePackage(tx, id, actor);

    if (old.shipment.recordStatus === ShipmentRecordStatus.CANCELLED) {
      throw new ApiError(
        httpStatus.BAD_REQUEST,
        PackageMessages.SHIPMENT_CANCELLED,
      );
    }

    if (old.status === payload.type) {
      throw new ApiError(httpStatus.BAD_REQUEST, PackageMessages.SAME_STATUS);
    }

    const description = toNullable(payload.description);
    const resolved = payload.type === PackageStatus.NORMAL;

    await tx.packageException.create({
      data: {
        packageId: id,
        type: payload.type,
        description,
        reportedById: actor.id,
      },
    });

    const updated = await tx.package.update({
      where: { id },
      data: { status: payload.type },
      include: detailInclude,
    });

    // shows in the shipment's tracking history for staff only
    await tx.shipmentEvent.create({
      data: {
        shipmentId: old.shipmentId,
        status: old.shipment.status,
        branchId: old.shipment.currentBranchId,
        notes: `Package ${old.packageNumber} ${resolved ? "resolved" : `reported ${payload.type.toLowerCase()}`}${description ? `: ${description}` : ""}`,
        isPublic: false,
        createdById: actor.id,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: resolved ? "RESOLVE" : "EXCEPTION",
        entity: "Package",
        entityId: id,
        oldData: { status: old.status },
        newData: { status: payload.type },
        reason: description,
      },
    });

    return updated;
  });
};

// ===============================
// DELETE
// ===============================

const deletePackage = async (id: string, actor: Actor) => {
  return prisma.$transaction(async (tx) => {
    const found = await findAccessiblePackage(tx, id, actor);

    assertPackagesEditable(found.shipment);

    // exceptions are removed with the package
    await tx.package.delete({ where: { id } });

    const remaining = await tx.package.count({
      where: { shipmentId: found.shipmentId },
    });

    if (remaining > 0) {
      await recalculateShipmentTotals(tx, found.shipmentId);
    } else {
      // no rows left: weight goes back to 0 and totals become hand-entered again
      await tx.shipment.update({
        where: { id: found.shipmentId },
        data: { totalWeight: 0 },
      });
    }

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "DELETE",
        entity: "Package",
        entityId: id,
        oldData: {
          packageNumber: found.packageNumber,
          shipmentId: found.shipmentId,
          weight: found.weight.toString(),
        },
      },
    });

    return { id, message: PackageMessages.DELETED };
  });
};

export const PackageServices = {
  createPackages,
  getAllPackages,
  getPackageById,
  lookupPackage,
  updatePackage,
  movePackage,
  recordPackageException,
  deletePackage,
};
