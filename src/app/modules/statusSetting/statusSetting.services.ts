import { Prisma, UserRole } from "@prisma/client";
import httpStatus from "http-status";
import prisma from "../../../shared/prisma";
import ApiError from "../../errors/ApiErrors";
import {
  DEFAULT_STATUS_SETTINGS,
  STATUS_SETTING_NULLABLE_FIELDS,
  STATUS_SETTING_SEARCHABLE_FIELDS,
  STATUS_SETTING_UPDATABLE_FIELDS,
  StatusSettingMessages,
} from "./statusSetting.constant";
import { TUpdateStatusSettingPayload } from "./statusSetting.validation";

type Actor = { id: string; role: UserRole };

// "" / "   " -> null, otherwise trimmed string
const toNullable = (value?: string | null) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

// Statuses are a fixed enum, so rows are created automatically (never by hand).
const ensureDefaults = async () => {
  const count = await prisma.statusSetting.count();

  if (count >= DEFAULT_STATUS_SETTINGS.length) return;

  await prisma.statusSetting.createMany({
    data: DEFAULT_STATUS_SETTINGS.map((item) => ({
      ...item,
      isPublicVisible: true,
      isActive: true,
    })),
    skipDuplicates: true,
  });
};

// ===============================
// GET ALL (small fixed list, no pagination)
// ===============================

const getAllStatusSettings = async (params: {
  searchTerm?: string;
  isActive?: string;
  isException?: string;
}) => {
  await ensureDefaults();

  const { searchTerm, isActive, isException } = params;

  const where: Prisma.StatusSettingWhereInput = {
    ...(searchTerm && {
      OR: STATUS_SETTING_SEARCHABLE_FIELDS.map((field) => ({
        [field]: { contains: searchTerm, mode: "insensitive" },
      })) as Prisma.StatusSettingWhereInput[],
    }),
    ...(isActive !== undefined && { isActive: String(isActive) === "true" }),
    ...(isException !== undefined && {
      isException: String(isException) === "true",
    }),
  };

  return prisma.statusSetting.findMany({
    where,
    orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
  });
};

// ===============================
// GET PUBLIC STATUS FLOW (no login, tracking page)
// ===============================

const getPublicStatusFlow = async () => {
  await ensureDefaults();

  const rows = await prisma.statusSetting.findMany({
    where: { isActive: true, isPublicVisible: true },
    orderBy: { sortOrder: "asc" },
    select: {
      status: true,
      label: true,
      publicLabel: true,
      color: true,
      sortOrder: true,
      isException: true,
    },
  });

  return rows.map((row) => ({
    status: row.status,
    label: row.publicLabel || row.label,
    color: row.color,
    sortOrder: row.sortOrder,
    isException: row.isException,
  }));
};

// ===============================
// GET BY ID
// ===============================

const getStatusSettingById = async (id: string) => {
  const setting = await prisma.statusSetting.findUnique({ where: { id } });

  if (!setting) {
    throw new ApiError(httpStatus.NOT_FOUND, StatusSettingMessages.NOT_FOUND);
  }

  return setting;
};

// ===============================
// UPDATE
// ===============================

const updateStatusSetting = async (
  id: string,
  payload: TUpdateStatusSettingPayload,
  actor: Actor,
) => {
  return prisma.$transaction(async (tx) => {
    const old = await tx.statusSetting.findUnique({ where: { id } });

    if (!old) {
      throw new ApiError(httpStatus.NOT_FOUND, StatusSettingMessages.NOT_FOUND);
    }

    const data: Record<string, unknown> = {};

    for (const key of STATUS_SETTING_UPDATABLE_FIELDS) {
      const value = (payload as Record<string, unknown>)[key];
      if (value === undefined) continue;

      if (typeof value === "string") {
        data[key] = STATUS_SETTING_NULLABLE_FIELDS.includes(key)
          ? toNullable(value)
          : value.trim();
      } else {
        data[key] = value;
      }
    }

    const updated = await tx.statusSetting.update({
      where: { id },
      data: data as Prisma.StatusSettingUncheckedUpdateInput,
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
        entity: "StatusSetting",
        entityId: id,
        oldData: oldData as Prisma.InputJsonValue,
        newData: data as Prisma.InputJsonValue,
      },
    });

    return updated;
  });
};

// ===============================
// RESET TO DEFAULT
// ===============================

const resetStatusSetting = async (id: string, actor: Actor) => {
  return prisma.$transaction(async (tx) => {
    const old = await tx.statusSetting.findUnique({ where: { id } });

    if (!old) {
      throw new ApiError(httpStatus.NOT_FOUND, StatusSettingMessages.NOT_FOUND);
    }

    const defaults = DEFAULT_STATUS_SETTINGS.find(
      (item) => item.status === old.status,
    );

    if (!defaults) {
      throw new ApiError(httpStatus.NOT_FOUND, StatusSettingMessages.NOT_FOUND);
    }

    const updated = await tx.statusSetting.update({
      where: { id },
      data: {
        label: defaults.label,
        publicLabel: defaults.publicLabel,
        description: null,
        color: defaults.color,
        sortOrder: defaults.sortOrder,
        notifyCustomer: defaults.notifyCustomer,
        isPublicVisible: true,
        isActive: true,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "RESET",
        entity: "StatusSetting",
        entityId: id,
        oldData: {
          label: old.label,
          publicLabel: old.publicLabel,
          color: old.color,
          sortOrder: old.sortOrder,
          isActive: old.isActive,
        },
        newData: {
          label: updated.label,
          publicLabel: updated.publicLabel,
          color: updated.color,
          sortOrder: updated.sortOrder,
          isActive: updated.isActive,
        },
      },
    });

    return updated;
  });
};

export const StatusSettingServices = {
  getAllStatusSettings,
  getPublicStatusFlow,
  getStatusSettingById,
  updateStatusSetting,
  resetStatusSetting,
};
