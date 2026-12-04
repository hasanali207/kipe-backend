import { CargoMode, PricingType, Prisma, UserRole } from "@prisma/client";
import httpStatus from "http-status";
import { paginationHelper } from "../../../helpers/paginationHelper";
import prisma from "../../../shared/prisma";
import ApiError from "../../errors/ApiErrors";
import { IPaginationOptions } from "../../interfaces/pagination";
import {
  SERVICE_TYPE_NULLABLE_FIELDS,
  SERVICE_TYPE_SEARCHABLE_FIELDS,
  SERVICE_TYPE_SORTABLE_FIELDS,
  SERVICE_TYPE_UPDATABLE_FIELDS,
  ServiceTypeMessages,
} from "./serviceType.constant";
import {
  TCalculateChargePayload,
  TCreateServiceTypePayload,
  TUpdateServiceTypePayload,
} from "./serviceType.validation";

type Actor = { id: string; role: UserRole };

type NumberLike = Prisma.Decimal | number | string;

// "" / "   " -> null, otherwise trimmed string
const toNullable = (value?: string | null) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

const normalizeCode = (code: string) => code.trim().toUpperCase();

// Decimal values are stored as strings inside audit JSON
const serialize = (value: unknown) =>
  value instanceof Prisma.Decimal ? value.toString() : value;

const isPositive = (value: NumberLike) => new Prisma.Decimal(value).gt(0);

// Flat needs a base charge, weight-based needs a per-kg rate
const assertPricingRules = (rule: {
  pricingType: PricingType;
  baseCharge: NumberLike;
  perKgRate: NumberLike;
}) => {
  if (rule.pricingType === PricingType.FLAT && !isPositive(rule.baseCharge)) {
    throw new ApiError(httpStatus.BAD_REQUEST, ServiceTypeMessages.FLAT_NEEDS_BASE);
  }

  if (
    rule.pricingType === PricingType.WEIGHT_BASED &&
    !isPositive(rule.perKgRate)
  ) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      ServiceTypeMessages.WEIGHT_NEEDS_RATE,
    );
  }
};

// ===============================
// CREATE
// ===============================

const createServiceType = async (
  payload: TCreateServiceTypePayload,
  actor: Actor,
) => {
  const code = normalizeCode(payload.code);
  const pricingType = payload.pricingType ?? PricingType.WEIGHT_BASED;
  const baseCharge = payload.baseCharge ?? 0;
  const perKgRate = payload.perKgRate ?? 0;

  assertPricingRules({ pricingType, baseCharge, perKgRate });

  return prisma.$transaction(async (tx) => {
    const exists = await tx.serviceType.findUnique({
      where: { code },
      select: { id: true },
    });

    if (exists) {
      throw new ApiError(httpStatus.CONFLICT, ServiceTypeMessages.CODE_EXISTS);
    }

    const serviceType = await tx.serviceType.create({
      data: {
        code,
        name: payload.name.trim(),
        description: toNullable(payload.description),
        cargoMode: payload.cargoMode ?? CargoMode.ROAD,
        pricingType,
        baseCharge,
        perKgRate,
        minCharge: payload.minCharge ?? 0,
        handlingFee: payload.handlingFee ?? 0,
        insuranceRatePercent: payload.insuranceRatePercent ?? 0,
        estimatedDays: payload.estimatedDays ?? null,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "CREATE",
        entity: "ServiceType",
        entityId: serviceType.id,
        newData: {
          code: serviceType.code,
          name: serviceType.name,
          cargoMode: serviceType.cargoMode,
          pricingType: serviceType.pricingType,
          baseCharge: serviceType.baseCharge.toString(),
          perKgRate: serviceType.perKgRate.toString(),
        },
      },
    });

    return serviceType;
  });
};

// ===============================
// GET ALL (pagination pattern)
// ===============================

const getAllServiceTypes = async (
  params: {
    searchTerm?: string;
    cargoMode?: CargoMode;
    pricingType?: PricingType;
    isActive?: string;
  },
  options: IPaginationOptions,
) => {
  const { limit, page, skip, sortBy, sortOrder } =
    paginationHelper.calculatePagination(options);

  const { searchTerm, cargoMode, pricingType, isActive } = params;

  const where: Prisma.ServiceTypeWhereInput = {
    ...(searchTerm && {
      OR: SERVICE_TYPE_SEARCHABLE_FIELDS.map((field) => ({
        [field]: { contains: searchTerm, mode: "insensitive" },
      })) as Prisma.ServiceTypeWhereInput[],
    }),
    ...(cargoMode && { cargoMode }),
    ...(pricingType && { pricingType }),
    ...(isActive !== undefined && {
      isActive: String(isActive) === "true",
    }),
  };

  const orderBy =
    sortBy && sortOrder && SERVICE_TYPE_SORTABLE_FIELDS.includes(sortBy)
      ? { [sortBy]: sortOrder }
      : { createdAt: "desc" as const };

  const [data, total] = await Promise.all([
    prisma.serviceType.findMany({
      where,
      skip,
      take: limit,
      orderBy,
      include: { _count: { select: { shipments: true } } },
    }),
    prisma.serviceType.count({ where }),
  ]);

  return {
    meta: { page, limit, total },
    data,
  };
};

// ===============================
// GET BY ID
// ===============================

const getServiceTypeById = async (id: string) => {
  const serviceType = await prisma.serviceType.findUnique({
    where: { id },
    include: { _count: { select: { shipments: true } } },
  });

  if (!serviceType) {
    throw new ApiError(httpStatus.NOT_FOUND, ServiceTypeMessages.NOT_FOUND);
  }

  return serviceType;
};

// ===============================
// UPDATE
// ===============================

const updateServiceType = async (
  id: string,
  payload: TUpdateServiceTypePayload,
  actor: Actor,
) => {
  return prisma.$transaction(async (tx) => {
    const old = await tx.serviceType.findUnique({ where: { id } });

    if (!old) {
      throw new ApiError(httpStatus.NOT_FOUND, ServiceTypeMessages.NOT_FOUND);
    }

    const data: Record<string, unknown> = {};

    for (const key of SERVICE_TYPE_UPDATABLE_FIELDS) {
      const value = (payload as Record<string, unknown>)[key];
      if (value === undefined) continue;

      if (typeof value === "string") {
        if (key === "code") {
          data[key] = normalizeCode(value);
        } else if (SERVICE_TYPE_NULLABLE_FIELDS.includes(key)) {
          data[key] = toNullable(value);
        } else {
          data[key] = value.trim();
        }
      } else {
        // numbers, booleans and null (clears estimatedDays)
        data[key] = value;
      }
    }

    // Check the pricing rule against the final (merged) values
    assertPricingRules({
      pricingType: (data.pricingType as PricingType) ?? old.pricingType,
      baseCharge: (data.baseCharge as number) ?? old.baseCharge,
      perKgRate: (data.perKgRate as number) ?? old.perKgRate,
    });

    if (typeof data.code === "string" && data.code !== old.code) {
      const exists = await tx.serviceType.findUnique({
        where: { code: data.code },
        select: { id: true },
      });

      if (exists) {
        throw new ApiError(httpStatus.CONFLICT, ServiceTypeMessages.CODE_EXISTS);
      }
    }

    const updated = await tx.serviceType.update({
      where: { id },
      data: data as Prisma.ServiceTypeUncheckedUpdateInput,
    });

    // Audit only the fields that were sent
    const oldData: Record<string, unknown> = {};
    for (const key of Object.keys(data)) {
      oldData[key] = serialize((old as Record<string, unknown>)[key]);
    }

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "UPDATE",
        entity: "ServiceType",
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

const deleteServiceType = async (id: string, actor: Actor) => {
  return prisma.$transaction(async (tx) => {
    const serviceType = await tx.serviceType.findUnique({
      where: { id },
      include: { _count: { select: { shipments: true } } },
    });

    if (!serviceType) {
      throw new ApiError(httpStatus.NOT_FOUND, ServiceTypeMessages.NOT_FOUND);
    }

    // Never silently drop history: block delete when shipments use it.
    if (serviceType._count.shipments > 0) {
      throw new ApiError(httpStatus.CONFLICT, ServiceTypeMessages.IN_USE);
    }

    await tx.serviceType.delete({ where: { id } });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "DELETE",
        entity: "ServiceType",
        entityId: id,
        oldData: {
          code: serviceType.code,
          name: serviceType.name,
          cargoMode: serviceType.cargoMode,
          pricingType: serviceType.pricingType,
        },
      },
    });

    return { id, message: ServiceTypeMessages.DELETED };
  });
};

// ===============================
// CALCULATE CHARGE (pricing rule preview, used when booking)
// freight   = FLAT: baseCharge | WEIGHT_BASED: baseCharge + perKgRate * weight
//             (never below minCharge)
// handling  = handlingFee
// insurance = declaredValue * insuranceRatePercent / 100
// ===============================

const round2 = (value: Prisma.Decimal) => value.toDecimalPlaces(2).toNumber();

const calculateCharge = async (id: string, payload: TCalculateChargePayload) => {
  const serviceType = await prisma.serviceType.findUnique({ where: { id } });

  if (!serviceType) {
    throw new ApiError(httpStatus.NOT_FOUND, ServiceTypeMessages.NOT_FOUND);
  }

  if (!serviceType.isActive) {
    throw new ApiError(httpStatus.BAD_REQUEST, ServiceTypeMessages.INACTIVE);
  }

  const weight = new Prisma.Decimal(payload.weight);

  let freight =
    serviceType.pricingType === PricingType.FLAT
      ? serviceType.baseCharge
      : serviceType.baseCharge.plus(serviceType.perKgRate.mul(weight));

  if (freight.lt(serviceType.minCharge)) {
    freight = serviceType.minCharge;
  }

  const handling = serviceType.handlingFee;

  const insurance = payload.declaredValue
    ? new Prisma.Decimal(payload.declaredValue)
        .mul(serviceType.insuranceRatePercent)
        .div(100)
    : new Prisma.Decimal(0);

  const total = freight.plus(handling).plus(insurance);

  return {
    serviceType: {
      id: serviceType.id,
      code: serviceType.code,
      name: serviceType.name,
      pricingType: serviceType.pricingType,
    },
    weight: payload.weight,
    declaredValue: payload.declaredValue ?? 0,
    freight: round2(freight),
    handling: round2(handling),
    insurance: round2(insurance),
    total: round2(total),
  };
};

export const ServiceTypeServices = {
  createServiceType,
  getAllServiceTypes,
  getServiceTypeById,
  updateServiceType,
  deleteServiceType,
  calculateCharge,
};
