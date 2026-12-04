import { BranchType, Prisma, UserRole } from "@prisma/client";
import httpStatus from "http-status";
import { paginationHelper } from "../../../helpers/paginationHelper";
import prisma from "../../../shared/prisma";
import ApiError from "../../errors/ApiErrors";
import { IPaginationOptions } from "../../interfaces/pagination";
import {
  BRANCH_NULLABLE_FIELDS,
  BRANCH_SEARCHABLE_FIELDS,
  BRANCH_SORTABLE_FIELDS,
  BRANCH_UPDATABLE_FIELDS,
  BranchMessages,
} from "./branch.constant";
import {
  TCreateBranchPayload,
  TUpdateBranchPayload,
} from "./branch.validation";

type Actor = { id: string; role: UserRole };

// "" / "   " -> null, otherwise trimmed string
const toNullable = (value?: string | null) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

const normalizeCode = (code: string) => code.trim().toUpperCase();

// ===============================
// CREATE
// ===============================

const createBranch = async (payload: TCreateBranchPayload, actor: Actor) => {
  const code = normalizeCode(payload.code);

  return prisma.$transaction(async (tx) => {
    const exists = await tx.branch.findUnique({
      where: { code },
      select: { id: true },
    });

    if (exists) {
      throw new ApiError(httpStatus.CONFLICT, BranchMessages.CODE_EXISTS);
    }

    const branch = await tx.branch.create({
      data: {
        code,
        name: payload.name.trim(),
        type: payload.type ?? BranchType.BRANCH,
        country: payload.country.trim(),
        city: payload.city.trim(),
        address: toNullable(payload.address),
        phone: toNullable(payload.phone),
        email: toNullable(payload.email),
        contactPerson: toNullable(payload.contactPerson),
      },
    });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "CREATE",
        entity: "Branch",
        entityId: branch.id,
        newData: {
          code: branch.code,
          name: branch.name,
          type: branch.type,
          country: branch.country,
          city: branch.city,
        },
      },
    });

    return branch;
  });
};

// ===============================
// GET ALL (pagination pattern)
// ===============================

const getAllBranches = async (
  params: {
    searchTerm?: string;
    type?: BranchType;
    country?: string;
    city?: string;
    isActive?: string;
  },
  options: IPaginationOptions,
) => {
  const { limit, page, skip, sortBy, sortOrder } =
    paginationHelper.calculatePagination(options);

  const { searchTerm, type, country, city, isActive } = params;

  const where: Prisma.BranchWhereInput = {
    ...(searchTerm && {
      OR: BRANCH_SEARCHABLE_FIELDS.map((field) => ({
        [field]: { contains: searchTerm, mode: "insensitive" },
      })) as Prisma.BranchWhereInput[],
    }),
    ...(type && { type }),
    ...(country && { country: { equals: country, mode: "insensitive" } }),
    ...(city && { city: { equals: city, mode: "insensitive" } }),
    ...(isActive !== undefined && {
      isActive: String(isActive) === "true",
    }),
  };

  const orderBy =
    sortBy && sortOrder && BRANCH_SORTABLE_FIELDS.includes(sortBy)
      ? { [sortBy]: sortOrder }
      : { createdAt: "desc" as const };

  const [data, total] = await Promise.all([
    prisma.branch.findMany({
      where,
      skip,
      take: limit,
      orderBy,
      include: {
        _count: { select: { staff: true, locations: true } },
      },
    }),
    prisma.branch.count({ where }),
  ]);

  return {
    meta: { page, limit, total },
    data,
  };
};

// ===============================
// GET BY ID
// ===============================

const getBranchById = async (id: string) => {
  const branch = await prisma.branch.findUnique({
    where: { id },
    include: {
      locations: {
        select: { id: true, code: true, description: true, isActive: true },
        orderBy: { code: "asc" },
      },
      _count: {
        select: {
          staff: true,
          locations: true,
          originShipments: true,
          destinationShipments: true,
          currentShipments: true,
          transfersFrom: true,
          transfersTo: true,
        },
      },
    },
  });

  if (!branch) {
    throw new ApiError(httpStatus.NOT_FOUND, BranchMessages.NOT_FOUND);
  }

  return branch;
};

// ===============================
// UPDATE
// ===============================

const updateBranch = async (
  id: string,
  payload: TUpdateBranchPayload,
  actor: Actor,
) => {
  return prisma.$transaction(async (tx) => {
    const old = await tx.branch.findUnique({ where: { id } });

    if (!old) {
      throw new ApiError(httpStatus.NOT_FOUND, BranchMessages.NOT_FOUND);
    }

    const data: Record<string, unknown> = {};

    for (const key of BRANCH_UPDATABLE_FIELDS) {
      const value = (payload as Record<string, unknown>)[key];
      if (value === undefined) continue;

      if (typeof value === "string") {
        if (key === "code") {
          data[key] = normalizeCode(value);
        } else if (BRANCH_NULLABLE_FIELDS.includes(key)) {
          data[key] = toNullable(value);
        } else {
          data[key] = value.trim();
        }
      } else {
        data[key] = value;
      }
    }

    if (typeof data.code === "string" && data.code !== old.code) {
      const exists = await tx.branch.findUnique({
        where: { code: data.code },
        select: { id: true },
      });

      if (exists) {
        throw new ApiError(httpStatus.CONFLICT, BranchMessages.CODE_EXISTS);
      }
    }

    const updated = await tx.branch.update({
      where: { id },
      data: data as Prisma.BranchUncheckedUpdateInput,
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
        entity: "Branch",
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

const deleteBranch = async (id: string, actor: Actor) => {
  return prisma.$transaction(async (tx) => {
    const branch = await tx.branch.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            staff: true,
            locations: true,
            originShipments: true,
            destinationShipments: true,
            currentShipments: true,
            events: true,
            transfersFrom: true,
            transfersTo: true,
          },
        },
      },
    });

    if (!branch) {
      throw new ApiError(httpStatus.NOT_FOUND, BranchMessages.NOT_FOUND);
    }

    // Never silently drop history: block delete when the branch is referenced.
    const inUse = Object.values(branch._count).some((count) => count > 0);

    if (inUse) {
      throw new ApiError(httpStatus.CONFLICT, BranchMessages.IN_USE);
    }

    await tx.branch.delete({ where: { id } });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "DELETE",
        entity: "Branch",
        entityId: id,
        oldData: {
          code: branch.code,
          name: branch.name,
          type: branch.type,
          city: branch.city,
        },
      },
    });

    return { id, message: BranchMessages.DELETED };
  });
};

export const BranchServices = {
  createBranch,
  getAllBranches,
  getBranchById,
  updateBranch,
  deleteBranch,
};
