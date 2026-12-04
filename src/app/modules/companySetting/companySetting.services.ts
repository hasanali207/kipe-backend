import { Prisma, UserRole } from "@prisma/client";
import prisma from "../../../shared/prisma";
import {
  COMPANY_SETTING_ID,
  COMPANY_SETTING_NULLABLE_FIELDS,
  COMPANY_SETTING_PUBLIC_SELECT,
  COMPANY_SETTING_UPDATABLE_FIELDS,
  COMPANY_SETTING_UPPERCASE_FIELDS,
  DEFAULT_COMPANY_SETTING,
} from "./companySetting.constant";
import { TUpdateCompanySettingPayload } from "./companySetting.validation";

type Actor = { id: string; role: UserRole };

// "" / "   " -> null, otherwise trimmed string
const toNullable = (value?: string | null) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

// The row is created on first access, so there is always exactly one
const getOrCreate = () =>
  prisma.companySetting.upsert({
    where: { id: COMPANY_SETTING_ID },
    update: {},
    create: { id: COMPANY_SETTING_ID, ...DEFAULT_COMPANY_SETTING },
  });

// ===============================
// GET (staff)
// ===============================

const getCompanySetting = async () => getOrCreate();

// ===============================
// GET PUBLIC BRANDING (no login, safe fields only)
// ===============================

const getPublicCompanySetting = async () => {
  await getOrCreate();

  return prisma.companySetting.findUniqueOrThrow({
    where: { id: COMPANY_SETTING_ID },
    select: COMPANY_SETTING_PUBLIC_SELECT,
  });
};

// ===============================
// UPDATE
// Changing a prefix only affects numbers generated after the change.
// ===============================

const updateCompanySetting = async (
  payload: TUpdateCompanySettingPayload,
  actor: Actor,
) => {
  return prisma.$transaction(async (tx) => {
    const old = await tx.companySetting.upsert({
      where: { id: COMPANY_SETTING_ID },
      update: {},
      create: { id: COMPANY_SETTING_ID, ...DEFAULT_COMPANY_SETTING },
    });

    const data: Record<string, unknown> = {};

    for (const key of COMPANY_SETTING_UPDATABLE_FIELDS) {
      const value = (payload as Record<string, unknown>)[key];
      if (value === undefined) continue;

      if (typeof value === "string") {
        if (COMPANY_SETTING_UPPERCASE_FIELDS.includes(key)) {
          data[key] = value.trim().toUpperCase();
        } else if (key === "email") {
          data[key] = toNullable(value)?.toLowerCase() ?? null;
        } else if (COMPANY_SETTING_NULLABLE_FIELDS.includes(key)) {
          data[key] = toNullable(value);
        } else {
          data[key] = value.trim();
        }
      } else {
        // numbers and null (clears retentionDays)
        data[key] = value;
      }
    }

    const updated = await tx.companySetting.update({
      where: { id: COMPANY_SETTING_ID },
      data: data as Prisma.CompanySettingUncheckedUpdateInput,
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
        entity: "CompanySetting",
        entityId: COMPANY_SETTING_ID,
        oldData: oldData as Prisma.InputJsonValue,
        newData: data as Prisma.InputJsonValue,
      },
    });

    return updated;
  });
};

export const CompanySettingServices = {
  getCompanySetting,
  getPublicCompanySetting,
  updateCompanySetting,
};
