import { Prisma, UserRole } from "@prisma/client";
import httpStatus from "http-status";
import { paginationHelper } from "../../../helpers/paginationHelper";
import prisma from "../../../shared/prisma";
import ApiError from "../../errors/ApiErrors";
import { IPaginationOptions } from "../../interfaces/pagination";
import {
  CUSTOMER_NULLABLE_FIELDS,
  CUSTOMER_SEARCHABLE_FIELDS,
  CUSTOMER_SEQUENCE_KEY,
  CUSTOMER_SORTABLE_FIELDS,
  CUSTOMER_UPDATABLE_FIELDS,
  CustomerMessages,
} from "./customer.constant";
import { TCreateCustomerPayload, TUpdateCustomerPayload } from "./customer.validation";

type Actor = { id: string; role: UserRole };

// "" / "   " -> null, otherwise trimmed string
const toNullable = (value?: string | null) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

// Emails are stored lowercase
const toNullableEmail = (value?: string | null) =>
  toNullable(value)?.toLowerCase() ?? null;

// CUS-000001 (prefix comes from CompanySetting.customerPrefix, default CUS)
const generateCustomerNumber = async (tx: Prisma.TransactionClient) => {
  const sequence = await tx.sequence.upsert({
    where: { key: CUSTOMER_SEQUENCE_KEY },
    update: { lastValue: { increment: 1 } },
    create: { key: CUSTOMER_SEQUENCE_KEY, lastValue: 1 },
  });

  const setting = await tx.companySetting.findUnique({
    where: { id: "default" },
    select: { customerPrefix: true },
  });

  const prefix = setting?.customerPrefix || "CUS";

  return `${prefix}-${String(sequence.lastValue).padStart(6, "0")}`;
};

// ===============================
// CREATE
// ===============================

const createCustomer = async (payload: TCreateCustomerPayload, actor: Actor) => {
  return prisma.$transaction(async (tx) => {
    const customerNumber = await generateCustomerNumber(tx);

    const customer = await tx.customer.create({
      data: {
        customerNumber,
        name: payload.name.trim(),
        companyName: toNullable(payload.companyName),
        phone: payload.phone.trim(),
        whatsapp: toNullable(payload.whatsapp),
        email: toNullableEmail(payload.email),
        country: toNullable(payload.country),
        city: toNullable(payload.city),
        address: toNullable(payload.address),
        notes: toNullable(payload.notes),
        isFrequent: payload.isFrequent ?? false,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "CREATE",
        entity: "Customer",
        entityId: customer.id,
        newData: {
          customerNumber: customer.customerNumber,
          name: customer.name,
          phone: customer.phone,
        },
      },
    });

    return customer;
  });
};

// ===============================
// GET ALL (pagination pattern)
// ===============================

const getAllCustomers = async (
  params: {
    searchTerm?: string;
    country?: string;
    city?: string;
    isFrequent?: string;
    isActive?: string;
  },
  options: IPaginationOptions,
) => {
  const { limit, page, skip, sortBy, sortOrder } =
    paginationHelper.calculatePagination(options);

  const { searchTerm, country, city, isFrequent, isActive } = params;

  const where: Prisma.CustomerWhereInput = {
    ...(searchTerm && {
      OR: CUSTOMER_SEARCHABLE_FIELDS.map((field) => ({
        [field]: { contains: searchTerm, mode: "insensitive" },
      })) as Prisma.CustomerWhereInput[],
    }),
    ...(country && { country: { equals: country, mode: "insensitive" } }),
    ...(city && { city: { equals: city, mode: "insensitive" } }),
    ...(isFrequent !== undefined && {
      isFrequent: String(isFrequent) === "true",
    }),
    ...(isActive !== undefined && {
      isActive: String(isActive) === "true",
    }),
  };

  const orderBy =
    sortBy && sortOrder && CUSTOMER_SORTABLE_FIELDS.includes(sortBy)
      ? { [sortBy]: sortOrder }
      : { createdAt: "desc" as const };

  const [data, total] = await Promise.all([
    prisma.customer.findMany({
      where,
      skip,
      take: limit,
      orderBy,
      include: {
        _count: {
          select: { sentShipments: true, receivedShipments: true },
        },
      },
    }),
    prisma.customer.count({ where }),
  ]);

  return {
    meta: { page, limit, total },
    data,
  };
};

// ===============================
// GET BY ID
// ===============================

const recentShipmentSelect = {
  take: 5,
  orderBy: { bookingDate: "desc" as const },
  select: {
    id: true,
    trackingNumber: true,
    status: true,
    bookingDate: true,
    originCity: true,
    destinationCity: true,
  },
};

const getCustomerById = async (id: string) => {
  const customer = await prisma.customer.findUnique({
    where: { id },
    include: {
      sentShipments: recentShipmentSelect,
      receivedShipments: recentShipmentSelect,
      _count: {
        select: { sentShipments: true, receivedShipments: true, invoices: true },
      },
    },
  });

  if (!customer) {
    throw new ApiError(httpStatus.NOT_FOUND, CustomerMessages.NOT_FOUND);
  }

  return customer;
};

// ===============================
// SHIPMENT HISTORY (sent + received, paginated)
// ===============================

const getCustomerShipments = async (id: string, options: IPaginationOptions) => {
  const customer = await prisma.customer.findUnique({
    where: { id },
    select: { id: true },
  });

  if (!customer) {
    throw new ApiError(httpStatus.NOT_FOUND, CustomerMessages.NOT_FOUND);
  }

  const { limit, page, skip } = paginationHelper.calculatePagination(options);

  const where: Prisma.ShipmentWhereInput = {
    OR: [{ senderId: id }, { receiverId: id }],
  };

  const [rows, total] = await Promise.all([
    prisma.shipment.findMany({
      where,
      skip,
      take: limit,
      orderBy: { bookingDate: "desc" },
      select: {
        id: true,
        trackingNumber: true,
        status: true,
        recordStatus: true,
        bookingDate: true,
        expectedDeliveryDate: true,
        originCity: true,
        destinationCity: true,
        packageCount: true,
        totalWeight: true,
        senderId: true,
        receiverId: true,
        sender: { select: { id: true, name: true } },
        receiver: { select: { id: true, name: true } },
      },
    }),
    prisma.shipment.count({ where }),
  ]);

  const data = rows.map((shipment) => ({
    ...shipment,
    direction: shipment.senderId === id ? "SENT" : "RECEIVED",
  }));

  return {
    meta: { page, limit, total },
    data,
  };
};

// ===============================
// UPDATE
// ===============================

const updateCustomer = async (
  id: string,
  payload: TUpdateCustomerPayload,
  actor: Actor,
) => {
  return prisma.$transaction(async (tx) => {
    const old = await tx.customer.findUnique({ where: { id } });

    if (!old) {
      throw new ApiError(httpStatus.NOT_FOUND, CustomerMessages.NOT_FOUND);
    }

    const data: Record<string, unknown> = {};

    for (const key of CUSTOMER_UPDATABLE_FIELDS) {
      const value = (payload as Record<string, unknown>)[key];
      if (value === undefined) continue;

      if (typeof value === "string") {
        if (key === "email") {
          data[key] = toNullableEmail(value);
        } else if (CUSTOMER_NULLABLE_FIELDS.includes(key)) {
          data[key] = toNullable(value);
        } else {
          data[key] = value.trim();
        }
      } else {
        data[key] = value;
      }
    }

    const updated = await tx.customer.update({
      where: { id },
      data: data as Prisma.CustomerUncheckedUpdateInput,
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
        entity: "Customer",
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

const deleteCustomer = async (id: string, actor: Actor) => {
  return prisma.$transaction(async (tx) => {
    const customer = await tx.customer.findUnique({
      where: { id },
      include: {
        _count: {
          select: { sentShipments: true, receivedShipments: true, invoices: true },
        },
      },
    });

    if (!customer) {
      throw new ApiError(httpStatus.NOT_FOUND, CustomerMessages.NOT_FOUND);
    }

    // Never silently drop history: block delete when the customer is referenced.
    const inUse =
      Object.values(customer._count).some((count) => count > 0) ||
      Boolean(customer.userId);

    if (inUse) {
      throw new ApiError(httpStatus.CONFLICT, CustomerMessages.IN_USE);
    }

    await tx.customer.delete({ where: { id } });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "DELETE",
        entity: "Customer",
        entityId: id,
        oldData: {
          customerNumber: customer.customerNumber,
          name: customer.name,
          phone: customer.phone,
        },
      },
    });

    return { id, message: CustomerMessages.DELETED };
  });
};

export const CustomerServices = {
  createCustomer,
  getAllCustomers,
  getCustomerById,
  getCustomerShipments,
  updateCustomer,
  deleteCustomer,
};
