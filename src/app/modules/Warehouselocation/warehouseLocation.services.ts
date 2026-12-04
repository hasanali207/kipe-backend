import { Prisma, UserRole } from "@prisma/client";
import httpStatus from "http-status";
import { paginationHelper } from "../../../helpers/paginationHelper";
import prisma from "../../../shared/prisma";
import ApiError from "../../errors/ApiErrors";
import { IPaginationOptions } from "../../interfaces/pagination";
import {
  WAREHOUSE_LOCATION_NULLABLE_FIELDS,
  WAREHOUSE_LOCATION_SORTABLE_FIELDS,
  WAREHOUSE_LOCATION_UPDATABLE_FIELDS,
  WarehouseLocationMessages,
} from "./warehouseLocation.constant";
import {
  TCreateWarehouseLocationPayload,
  TUpdateWarehouseLocationPayload,
} from "./warehouseLocation.validation";

type Actor = { id: string; role: UserRole };

// "" / "   " -> null, otherwise trimmed string
const toNullable = (value?: string | null) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

const normalizeCode = (code: string) => code.trim().toUpperCase();

const branchSelect = { select: { id: true, code: true, name: true } };

// ===============================
// CREATE
// ===============================

const createWarehouseLocation = async (
  payload: TCreateWarehouseLocationPayload,
  actor: Actor,
) => {
  const code = normalizeCode(payload.code);

  return prisma.$transaction(async (tx) => {
    const branch = await tx.branch.findUnique({
      where: { id: payload.branchId },
      select: { id: true, isActive: true },
    });

    if (!branch) {
      throw new ApiError(
        httpStatus.NOT_FOUND,
        WarehouseLocationMessages.BRANCH_NOT_FOUND,
      );
    }

    if (!branch.isActive) {
      throw new ApiError(
        httpStatus.BAD_REQUEST,
        WarehouseLocationMessages.BRANCH_INACTIVE,
      );
    }

    const exists = await tx.warehouseLocation.findUnique({
      where: { branchId_code: { branchId: branch.id, code } },
      select: { id: true },
    });

    if (exists) {
      throw new ApiError(
        httpStatus.CONFLICT,
        WarehouseLocationMessages.CODE_EXISTS,
      );
    }

    const location = await tx.warehouseLocation.create({
      data: {
        branchId: branch.id,
        code,
        description: toNullable(payload.description),
      },
      include: { branch: branchSelect },
    });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "CREATE",
        entity: "WarehouseLocation",
        entityId: location.id,
        newData: {
          branchId: location.branchId,
          code: location.code,
          description: location.description,
        },
      },
    });

    return location;
  });
};

// ===============================
// GET ALL (pagination pattern)
// ===============================

const getAllWarehouseLocations = async (
  params: { searchTerm?: string; branchId?: string; isActive?: string },
  options: IPaginationOptions,
) => {
  const { limit, page, skip, sortBy, sortOrder } =
    paginationHelper.calculatePagination(options);

  const { searchTerm, branchId, isActive } = params;

  const where: Prisma.WarehouseLocationWhereInput = {
    ...(searchTerm && {
      OR: [
        { code: { contains: searchTerm, mode: "insensitive" } },
        { description: { contains: searchTerm, mode: "insensitive" } },
        { branch: { name: { contains: searchTerm, mode: "insensitive" } } },
      ],
    }),
    ...(branchId && { branchId }),
    ...(isActive !== undefined && {
      isActive: String(isActive) === "true",
    }),
  };

  const orderBy =
    sortBy && sortOrder && WAREHOUSE_LOCATION_SORTABLE_FIELDS.includes(sortBy)
      ? { [sortBy]: sortOrder }
      : { createdAt: "desc" as const };

  const [data, total] = await Promise.all([
    prisma.warehouseLocation.findMany({
      where,
      skip,
      take: limit,
      orderBy,
      include: {
        branch: branchSelect,
        _count: { select: { packages: true } },
      },
    }),
    prisma.warehouseLocation.count({ where }),
  ]);

  return {
    meta: { page, limit, total },
    data,
  };
};

// ===============================
// GET BY ID
// ===============================

const getWarehouseLocationById = async (id: string) => {
  const location = await prisma.warehouseLocation.findUnique({
    where: { id },
    include: {
      branch: { select: { id: true, code: true, name: true, type: true } },
      _count: { select: { packages: true } },
    },
  });

  if (!location) {
    throw new ApiError(
      httpStatus.NOT_FOUND,
      WarehouseLocationMessages.NOT_FOUND,
    );
  }

  return location;
};

// ===============================
// UPDATE
// ===============================

const updateWarehouseLocation = async (
  id: string,
  payload: TUpdateWarehouseLocationPayload,
  actor: Actor,
) => {
  return prisma.$transaction(async (tx) => {
    const old = await tx.warehouseLocation.findUnique({ where: { id } });

    if (!old) {
      throw new ApiError(
        httpStatus.NOT_FOUND,
        WarehouseLocationMessages.NOT_FOUND,
      );
    }

    const data: Record<string, unknown> = {};

    for (const key of WAREHOUSE_LOCATION_UPDATABLE_FIELDS) {
      const value = (payload as Record<string, unknown>)[key];
      if (value === undefined) continue;

      if (typeof value === "string") {
        if (key === "code") {
          data[key] = normalizeCode(value);
        } else if (WAREHOUSE_LOCATION_NULLABLE_FIELDS.includes(key)) {
          data[key] = toNullable(value);
        } else {
          data[key] = value.trim();
        }
      } else {
        data[key] = value;
      }
    }

    if (typeof data.code === "string" && data.code !== old.code) {
      const exists = await tx.warehouseLocation.findUnique({
        where: { branchId_code: { branchId: old.branchId, code: data.code } },
        select: { id: true },
      });

      if (exists) {
        throw new ApiError(
          httpStatus.CONFLICT,
          WarehouseLocationMessages.CODE_EXISTS,
        );
      }
    }

    const updated = await tx.warehouseLocation.update({
      where: { id },
      data: data as Prisma.WarehouseLocationUncheckedUpdateInput,
      include: { branch: branchSelect },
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
        entity: "WarehouseLocation",
        entityId: id,
        oldData: oldData as Prisma.InputJsonValue,
        newData: data as Prisma.InputJsonValue,
      },
    });

    return updated;
  });
};

// ===============================
// DELETE
// ===============================

const deleteWarehouseLocation = async (id: string, actor: Actor) => {
  return prisma.$transaction(async (tx) => {
    const location = await tx.warehouseLocation.findUnique({
      where: { id },
      include: { _count: { select: { packages: true } } },
    });

    if (!location) {
      throw new ApiError(
        httpStatus.NOT_FOUND,
        WarehouseLocationMessages.NOT_FOUND,
      );
    }

    // Never silently unlink packages from their storage location.
    if (location._count.packages > 0) {
      throw new ApiError(
        httpStatus.CONFLICT,
        WarehouseLocationMessages.IN_USE,
      );
    }

    await tx.warehouseLocation.delete({ where: { id } });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "DELETE",
        entity: "WarehouseLocation",
        entityId: id,
        oldData: {
          branchId: location.branchId,
          code: location.code,
          description: location.description,
        },
      },
    });

    return { id, message: WarehouseLocationMessages.DELETED };
  });
};

export const WarehouseLocationServices = {
  createWarehouseLocation,
  getAllWarehouseLocations,
  getWarehouseLocationById,
  updateWarehouseLocation,
  deleteWarehouseLocation,
};
