import { ChargeType, Prisma, ShipmentRecordStatus } from "@prisma/client";
import httpStatus from "http-status";
import { paginationHelper } from "../../../helpers/paginationHelper";
import prisma from "../../../shared/prisma";
import ApiError from "../../errors/ApiErrors";
import { IPaginationOptions } from "../../interfaces/pagination";
import { Actor, getActorScope } from "../shipment/shipment.helpers";
import {
  AUTO_PRICING_TYPES,
  CHARGE_NULLABLE_FIELDS,
  CHARGE_SORTABLE_FIELDS,
  CHARGE_UPDATABLE_FIELDS,
  ChargeMessages,
  LOCKING_INVOICE_STATUSES,
} from "./charge.constant";
import {
  TApplyServicePricingPayload,
  TCreateChargePayload,
  TUpdateChargePayload,
} from "./charge.validation";

const listInclude = {
  shipment: {
    select: { id: true, trackingNumber: true, status: true, recordStatus: true, currency: true },
  },
} satisfies Prisma.ChargeItemInclude;

const toNullable = (value?: string | null) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

// Shipment must be reachable by the actor, not cancelled, and not already invoiced
const assertShipmentChargeable = async (
  tx: Prisma.TransactionClient,
  shipmentId: string,
  actor: Actor,
) => {
  const scope = await getActorScope(actor);

  const shipment = await tx.shipment.findFirst({
    where: { AND: [{ id: shipmentId }, scope] },
    select: { id: true, trackingNumber: true, recordStatus: true },
  });

  if (!shipment) {
    throw new ApiError(httpStatus.NOT_FOUND, ChargeMessages.SHIPMENT_NOT_FOUND);
  }

  if (shipment.recordStatus === ShipmentRecordStatus.CANCELLED) {
    throw new ApiError(httpStatus.BAD_REQUEST, ChargeMessages.SHIPMENT_CANCELLED);
  }

  const issued = await tx.invoice.count({
    where: { shipmentId, status: { in: LOCKING_INVOICE_STATUSES } },
  });

  if (issued > 0) {
    throw new ApiError(httpStatus.CONFLICT, ChargeMessages.INVOICE_ISSUED);
  }

  return shipment;
};

const findAccessibleCharge = async (
  tx: Prisma.TransactionClient,
  id: string,
  actor: Actor,
) => {
  const scope = await getActorScope(actor);

  const charge = await tx.chargeItem.findFirst({
    where: { AND: [{ id }, { shipment: scope }] },
  });

  if (!charge) {
    throw new ApiError(httpStatus.NOT_FOUND, ChargeMessages.NOT_FOUND);
  }

  return charge;
};

// ===============================
// CREATE
// ===============================

const createCharge = async (payload: TCreateChargePayload, actor: Actor) => {
  return prisma.$transaction(async (tx) => {
    const shipment = await assertShipmentChargeable(tx, payload.shipmentId, actor);

    const charge = await tx.chargeItem.create({
      data: {
        shipmentId: shipment.id,
        type: payload.type,
        description: toNullable(payload.description),
        amount: payload.amount,
      },
      include: listInclude,
    });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "CREATE",
        entity: "ChargeItem",
        entityId: charge.id,
        newData: {
          shipmentId: shipment.id,
          trackingNumber: shipment.trackingNumber,
          type: charge.type,
          amount: charge.amount.toString(),
        },
      },
    });

    return charge;
  });
};

// ===============================
// GET ALL (pagination pattern)
// ===============================

const getAllCharges = async (
  params: { searchTerm?: string; shipmentId?: string; type?: ChargeType },
  options: IPaginationOptions,
  actor: Actor,
) => {
  const { limit, page, skip, sortBy, sortOrder } =
    paginationHelper.calculatePagination(options);

  const { searchTerm, shipmentId, type } = params;

  const scope = await getActorScope(actor);

  const conditions: Prisma.ChargeItemWhereInput[] = [{ shipment: scope }];

  if (searchTerm) {
    const contains = { contains: searchTerm, mode: "insensitive" as const };

    conditions.push({
      OR: [{ description: contains }, { shipment: { trackingNumber: contains } }],
    });
  }

  conditions.push({
    ...(shipmentId && { shipmentId }),
    ...(type && { type }),
  });

  const where: Prisma.ChargeItemWhereInput = { AND: conditions };

  const orderBy =
    sortBy && sortOrder && CHARGE_SORTABLE_FIELDS.includes(sortBy)
      ? { [sortBy]: sortOrder }
      : { createdAt: "desc" as const };

  const [data, total, sum] = await Promise.all([
    prisma.chargeItem.findMany({ where, skip, take: limit, orderBy, include: listInclude }),
    prisma.chargeItem.count({ where }),
    prisma.chargeItem.aggregate({ where, _sum: { amount: true } }),
  ]);

  return {
    meta: { page, limit, total },
    // total of every charge that matches the filters (not only this page)
    totalAmount: sum._sum.amount ?? new Prisma.Decimal(0),
    data,
  };
};

// ===============================
// GET BY ID
// ===============================

const getChargeById = async (id: string, actor: Actor) => {
  const scope = await getActorScope(actor);

  const charge = await prisma.chargeItem.findFirst({
    where: { AND: [{ id }, { shipment: scope }] },
    include: listInclude,
  });

  if (!charge) {
    throw new ApiError(httpStatus.NOT_FOUND, ChargeMessages.NOT_FOUND);
  }

  return charge;
};

// ===============================
// UPDATE
// ===============================

const updateCharge = async (id: string, payload: TUpdateChargePayload, actor: Actor) => {
  return prisma.$transaction(async (tx) => {
    const old = await findAccessibleCharge(tx, id, actor);

    await assertShipmentChargeable(tx, old.shipmentId, actor);

    const data: Record<string, unknown> = {};

    for (const key of CHARGE_UPDATABLE_FIELDS) {
      const value = (payload as Record<string, unknown>)[key];
      if (value === undefined) continue;

      data[key] =
        typeof value === "string" && CHARGE_NULLABLE_FIELDS.includes(key)
          ? toNullable(value)
          : value;
    }

    const updated = await tx.chargeItem.update({
      where: { id },
      data: data as Prisma.ChargeItemUncheckedUpdateInput,
      include: listInclude,
    });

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
        entity: "ChargeItem",
        entityId: id,
        oldData: JSON.parse(JSON.stringify(oldData)) as Prisma.InputJsonValue,
        newData: JSON.parse(JSON.stringify(data)) as Prisma.InputJsonValue,
      },
    });

    return updated;
  });
};

// ===============================
// DELETE
// ===============================

const deleteCharge = async (id: string, actor: Actor) => {
  return prisma.$transaction(async (tx) => {
    const charge = await findAccessibleCharge(tx, id, actor);

    await assertShipmentChargeable(tx, charge.shipmentId, actor);

    await tx.chargeItem.delete({ where: { id } });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "DELETE",
        entity: "ChargeItem",
        entityId: id,
        oldData: {
          shipmentId: charge.shipmentId,
          type: charge.type,
          amount: charge.amount.toString(),
        },
      },
    });

    return { id, message: ChargeMessages.DELETED };
  });
};

// ===============================
// APPLY SERVICE PRICING
// freight   = FLAT: baseCharge | WEIGHT_BASED: baseCharge + perKgRate * weight
//             (never below minCharge)
// handling  = handlingFee
// insurance = declaredValue * insuranceRatePercent / 100
// Amounts that come to 0 are skipped.
// ===============================

const applyServicePricing = async (payload: TApplyServicePricingPayload, actor: Actor) => {
  return prisma.$transaction(async (tx) => {
    const shipment = await assertShipmentChargeable(tx, payload.shipmentId, actor);

    const full = await tx.shipment.findUniqueOrThrow({
      where: { id: shipment.id },
      select: {
        totalWeight: true,
        declaredValue: true,
        serviceType: {
          select: {
            name: true,
            pricingType: true,
            baseCharge: true,
            perKgRate: true,
            minCharge: true,
            handlingFee: true,
            insuranceRatePercent: true,
          },
        },
      },
    });

    const rule = full.serviceType;

    let freight =
      rule.pricingType === "FLAT"
        ? rule.baseCharge
        : rule.baseCharge.plus(rule.perKgRate.mul(full.totalWeight));

    if (freight.lt(rule.minCharge)) freight = rule.minCharge;

    const insurance = full.declaredValue
      ? full.declaredValue.mul(rule.insuranceRatePercent).div(100)
      : new Prisma.Decimal(0);

    const calculated: { type: ChargeType; description: string; amount: Prisma.Decimal }[] = [
      { type: ChargeType.FREIGHT, description: `${rule.name} freight`, amount: freight },
      { type: ChargeType.HANDLING, description: `${rule.name} handling`, amount: rule.handlingFee },
      { type: ChargeType.INSURANCE, description: `${rule.name} insurance`, amount: insurance },
    ]
      .map((item) => ({ ...item, amount: item.amount.toDecimalPlaces(2) }))
      .filter((item) => item.amount.gt(0));

    if (calculated.length === 0) {
      throw new ApiError(httpStatus.BAD_REQUEST, ChargeMessages.NOTHING_TO_APPLY);
    }

    const existing = await tx.chargeItem.count({
      where: { shipmentId: shipment.id, type: { in: AUTO_PRICING_TYPES } },
    });

    if (existing > 0) {
      if (!payload.replaceExisting) {
        throw new ApiError(httpStatus.CONFLICT, ChargeMessages.PRICING_EXISTS);
      }

      await tx.chargeItem.deleteMany({
        where: { shipmentId: shipment.id, type: { in: AUTO_PRICING_TYPES } },
      });
    }

    await tx.chargeItem.createMany({
      data: calculated.map((item) => ({ shipmentId: shipment.id, ...item })),
    });

    const charges = await tx.chargeItem.findMany({
      where: { shipmentId: shipment.id },
      orderBy: { createdAt: "asc" },
      include: listInclude,
    });

    const total = charges.reduce((sum, item) => sum.plus(item.amount), new Prisma.Decimal(0));

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "APPLY_PRICING",
        entity: "ChargeItem",
        entityId: shipment.id,
        newData: {
          trackingNumber: shipment.trackingNumber,
          created: calculated.map((item) => ({ type: item.type, amount: item.amount.toString() })),
        },
      },
    });

    return { charges, total };
  });
};

export const ChargeServices = {
  createCharge,
  getAllCharges,
  getChargeById,
  updateCharge,
  deleteCharge,
  applyServicePricing,
};
