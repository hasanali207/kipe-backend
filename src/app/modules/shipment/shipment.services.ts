import {
  CargoMode,
  Prisma,
  ShipmentRecordStatus,
  ShipmentStatus,
  UserRole,
} from "@prisma/client";
import { randomBytes } from "crypto";
import httpStatus from "http-status";
import { paginationHelper } from "../../../helpers/paginationHelper";
import prisma from "../../../shared/prisma";
import ApiError from "../../errors/ApiErrors";
import { IPaginationOptions } from "../../interfaces/pagination";
import {
  DEFAULT_CARGO_MODE,
  SHIPMENT_DATE_FIELDS,
  SHIPMENT_FULL_EDIT_FIELDS,
  SHIPMENT_LIMITED_EDIT_FIELDS,
  SHIPMENT_NULLABLE_FIELDS,
  SHIPMENT_SEQUENCE_KEY,
  SHIPMENT_SORTABLE_FIELDS,
  ShipmentMessages,
  TERMINAL_STATUSES,
} from "./shipment.constant";
import {
  Actor,
  assertStatusTransition,
  getActorScope,
  getReachedFlowIndex,
  viewFor,
} from "./shipment.helpers";
import {
  TCancelShipmentPayload,
  TCreateShipmentPayload,
  TUpdateShipmentPayload,
  TUpdateShipmentStatusPayload,
} from "./shipment.validation";

// ===============================
// SHARED SELECTS
// ===============================

const partySelect = {
  select: {
    id: true,
    customerNumber: true,
    name: true,
    companyName: true,
    phone: true,
    email: true,
    city: true,
    country: true,
    address: true,
  },
};

const branchSelect = { select: { id: true, code: true, name: true, city: true } };

const listInclude = {
  sender: { select: { id: true, customerNumber: true, name: true, phone: true } },
  receiver: { select: { id: true, customerNumber: true, name: true, phone: true } },
  serviceType: { select: { id: true, code: true, name: true } },
  originBranch: branchSelect,
  destinationBranch: branchSelect,
  currentBranch: branchSelect,
  _count: { select: { packages: true } },
} satisfies Prisma.ShipmentInclude;

const detailInclude = {
  sender: partySelect,
  receiver: partySelect,
  serviceType: { select: { id: true, code: true, name: true, cargoMode: true } },
  originBranch: branchSelect,
  destinationBranch: branchSelect,
  currentBranch: branchSelect,
  createdBy: { select: { id: true, name: true } },
  packages: { orderBy: { packageNumber: "asc" as const } },
  events: {
    orderBy: { eventTime: "desc" as const },
    include: {
      branch: { select: { id: true, code: true, name: true } },
      createdBy: { select: { id: true, name: true } },
    },
  },
  charges: { orderBy: { createdAt: "asc" as const } },
  invoices: {
    select: {
      id: true,
      invoiceNumber: true,
      status: true,
      total: true,
      paidAmount: true,
    },
  },
  deliveries: {
    select: {
      id: true,
      deliveryNumber: true,
      status: true,
      plannedDate: true,
      completedAt: true,
    },
  },
  _count: { select: { packages: true, events: true } },
} satisfies Prisma.ShipmentInclude;

// ===============================
// SMALL HELPERS
// ===============================

// "" / "   " -> null, otherwise trimmed string
const toNullable = (value?: string | null) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

// Random 3-character suffix so tracking numbers cannot be guessed one by one
// on the public tracking page.
const generateTrackingNumber = async (tx: Prisma.TransactionClient) => {
  const sequence = await tx.sequence.upsert({
    where: { key: SHIPMENT_SEQUENCE_KEY },
    update: { lastValue: { increment: 1 } },
    create: { key: SHIPMENT_SEQUENCE_KEY, lastValue: 1 },
  });

  const setting = await tx.companySetting.findUnique({
    where: { id: "default" },
    select: { trackingPrefix: true },
  });

  const prefix = setting?.trackingPrefix || "AIL";
  const suffix = randomBytes(3).toString("hex").slice(0, 3).toUpperCase();

  return `${prefix}-${String(sequence.lastValue).padStart(6, "0")}${suffix}`;
};

const assertCustomer = async (
  tx: Prisma.TransactionClient,
  id: string,
  notFoundMessage: string,
) => {
  const customer = await tx.customer.findUnique({
    where: { id },
    select: { id: true, isActive: true, city: true, country: true, address: true },
  });

  if (!customer) throw new ApiError(httpStatus.NOT_FOUND, notFoundMessage);

  if (!customer.isActive) {
    throw new ApiError(httpStatus.BAD_REQUEST, ShipmentMessages.CUSTOMER_INACTIVE);
  }

  return customer;
};

const assertBranch = async (tx: Prisma.TransactionClient, id: string) => {
  const branch = await tx.branch.findUnique({
    where: { id },
    select: { id: true, isActive: true, city: true, country: true },
  });

  if (!branch) {
    throw new ApiError(httpStatus.NOT_FOUND, ShipmentMessages.BRANCH_NOT_FOUND);
  }

  if (!branch.isActive) {
    throw new ApiError(httpStatus.BAD_REQUEST, ShipmentMessages.BRANCH_INACTIVE);
  }

  return branch;
};

const assertServiceType = async (tx: Prisma.TransactionClient, id: string) => {
  const serviceType = await tx.serviceType.findUnique({
    where: { id },
    select: { id: true, isActive: true, cargoMode: true, estimatedDays: true },
  });

  if (!serviceType) {
    throw new ApiError(httpStatus.NOT_FOUND, ShipmentMessages.SERVICE_NOT_FOUND);
  }

  if (!serviceType.isActive) {
    throw new ApiError(httpStatus.BAD_REQUEST, ShipmentMessages.SERVICE_INACTIVE);
  }

  return serviceType;
};

const addDays = (date: Date, days: number) => {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
};

// Loads a shipment the actor is allowed to see (branch staff are scoped)
const findAccessible = async (
  tx: Prisma.TransactionClient,
  id: string,
  actor: Actor,
) => {
  const scope = await getActorScope(actor);

  const shipment = await tx.shipment.findFirst({
    where: { AND: [{ id }, scope] },
  });

  if (!shipment) {
    throw new ApiError(httpStatus.NOT_FOUND, ShipmentMessages.NOT_FOUND);
  }

  return shipment;
};

// ===============================
// CREATE
// ===============================

const createShipment = async (payload: TCreateShipmentPayload, actor: Actor) => {
  // same key twice (double click / retry) returns the first shipment
  if (payload.idempotencyKey) {
    const existing = await prisma.shipment.findUnique({
      where: { idempotencyKey: payload.idempotencyKey },
      include: detailInclude,
    });

    if (existing) return existing;
  }

  if (payload.manualReference && actor.role === UserRole.BRANCH_STAFF) {
    throw new ApiError(httpStatus.FORBIDDEN, ShipmentMessages.MANUAL_REF_FORBIDDEN);
  }

  const manualReference = toNullable(payload.manualReference)?.toUpperCase() ?? null;
  const isDraft = payload.saveAsDraft === true;

  return prisma.$transaction(async (tx) => {
    const sender = await assertCustomer(tx, payload.senderId, ShipmentMessages.SENDER_NOT_FOUND);
    const receiver = await assertCustomer(tx, payload.receiverId, ShipmentMessages.RECEIVER_NOT_FOUND);
    const serviceType = await assertServiceType(tx, payload.serviceTypeId);

    // branch staff book from their own branch by default
    let originBranchId = payload.originBranchId ?? null;

    if (!originBranchId && actor.role === UserRole.BRANCH_STAFF) {
      const user = await tx.user.findUnique({
        where: { id: actor.id },
        select: { branchId: true },
      });
      originBranchId = user?.branchId ?? null;
    }

    const originBranch = originBranchId ? await assertBranch(tx, originBranchId) : null;
    const destinationBranch = payload.destinationBranchId
      ? await assertBranch(tx, payload.destinationBranchId)
      : null;

    // fall back to branch / customer details so staff type less
    const originCity = toNullable(payload.originCity) ?? originBranch?.city ?? sender.city;
    const destinationCity =
      toNullable(payload.destinationCity) ?? destinationBranch?.city ?? receiver.city;
    const deliveryAddress = toNullable(payload.deliveryAddress) ?? receiver.address;

    if (!originCity) throw new ApiError(httpStatus.BAD_REQUEST, ShipmentMessages.ORIGIN_MISSING);
    if (!destinationCity) throw new ApiError(httpStatus.BAD_REQUEST, ShipmentMessages.DESTINATION_MISSING);
    if (!deliveryAddress) throw new ApiError(httpStatus.BAD_REQUEST, ShipmentMessages.ADDRESS_MISSING);

    if (manualReference) {
      const exists = await tx.shipment.findUnique({
        where: { manualReference },
        select: { id: true },
      });

      if (exists) {
        throw new ApiError(httpStatus.CONFLICT, ShipmentMessages.MANUAL_REF_EXISTS);
      }
    }

    const trackingNumber = await generateTrackingNumber(tx);

    const setting = await tx.companySetting.findUnique({
      where: { id: "default" },
      select: { defaultCurrency: true },
    });

    // package rows decide the count and weight when they are sent
    const packages = payload.packages ?? [];
    const hasPackages = packages.length > 0;

    const totalWeight = hasPackages
      ? packages.reduce((sum, item) => sum.plus(item.weight), new Prisma.Decimal(0))
      : new Prisma.Decimal(payload.totalWeight ?? 0);

    const bookingDate = payload.bookingDate ? new Date(payload.bookingDate) : new Date();

    const expectedDeliveryDate = payload.expectedDeliveryDate
      ? new Date(payload.expectedDeliveryDate)
      : serviceType.estimatedDays
        ? addDays(bookingDate, serviceType.estimatedDays)
        : null;

    const shipment = await tx.shipment.create({
      data: {
        idempotencyKey: payload.idempotencyKey ?? null,
        trackingNumber,
        manualReference,
        recordStatus: isDraft ? ShipmentRecordStatus.DRAFT : ShipmentRecordStatus.BOOKED,
        status: ShipmentStatus.BOOKED,
        senderId: sender.id,
        receiverId: receiver.id,
        originBranchId: originBranch?.id ?? null,
        destinationBranchId: destinationBranch?.id ?? null,
        currentBranchId: isDraft ? null : (originBranch?.id ?? null),
        originCountry: toNullable(payload.originCountry) ?? originBranch?.country ?? sender.country,
        originCity,
        destinationCountry:
          toNullable(payload.destinationCountry) ?? destinationBranch?.country ?? receiver.country,
        destinationCity,
        pickupAddress: toNullable(payload.pickupAddress),
        deliveryAddress,
        serviceTypeId: serviceType.id,
        cargoMode: payload.cargoMode ?? serviceType.cargoMode ?? DEFAULT_CARGO_MODE,
        bookingDate,
        expectedDeliveryDate,
        cargoDescription: payload.cargoDescription.trim(),
        packageCount: hasPackages ? packages.length : (payload.packageCount ?? 1),
        totalWeight,
        length: payload.length ?? null,
        width: payload.width ?? null,
        height: payload.height ?? null,
        declaredValue: payload.declaredValue ?? null,
        currency: payload.currency?.trim().toUpperCase() ?? setting?.defaultCurrency ?? "USD",
        handlingInstructions: toNullable(payload.handlingInstructions),
        internalNotes: toNullable(payload.internalNotes),
        createdById: actor.id,
        packages: hasPackages
          ? {
              // barcode value: <tracking number>-01, -02 ...
              create: packages.map((item, index) => ({
                packageNumber: `${trackingNumber}-${String(index + 1).padStart(2, "0")}`,
                packageType: toNullable(item.packageType),
                quantity: item.quantity ?? 1,
                weight: item.weight,
                length: item.length ?? null,
                width: item.width ?? null,
                height: item.height ?? null,
                contentsDescription: toNullable(item.contentsDescription),
              })),
            }
          : undefined,
      },
    });

    // a booked shipment starts its tracking history right away
    if (!isDraft) {
      await tx.shipmentEvent.create({
        data: {
          shipmentId: shipment.id,
          status: ShipmentStatus.BOOKED,
          branchId: shipment.originBranchId,
          location: originCity,
          publicNote: "Shipment booked",
          isPublic: true,
          createdById: actor.id,
        },
      });
    }

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "CREATE",
        entity: "Shipment",
        entityId: shipment.id,
        newData: {
          trackingNumber,
          recordStatus: shipment.recordStatus,
          senderId: shipment.senderId,
          receiverId: shipment.receiverId,
          serviceTypeId: shipment.serviceTypeId,
          packageCount: shipment.packageCount,
        },
      },
    });

    return tx.shipment.findUniqueOrThrow({
      where: { id: shipment.id },
      include: detailInclude,
    });
  });
};

// ===============================
// GET ALL (pagination pattern)
// ===============================

const getAllShipments = async (
  params: {
    searchTerm?: string;
    status?: ShipmentStatus;
    recordStatus?: ShipmentRecordStatus;
    senderId?: string;
    receiverId?: string;
    originBranchId?: string;
    destinationBranchId?: string;
    currentBranchId?: string;
    serviceTypeId?: string;
    cargoMode?: CargoMode;
    from?: string;
    to?: string;
    overdue?: string;
  },
  options: IPaginationOptions,
  actor: Actor,
) => {
  const { limit, page, skip, sortBy, sortOrder } =
    paginationHelper.calculatePagination(options);

  const { searchTerm, from, to, overdue, ...filters } = params;

  const scope = await getActorScope(actor);

  const conditions: Prisma.ShipmentWhereInput[] = [scope];

  if (searchTerm) {
    const contains = { contains: searchTerm, mode: "insensitive" as const };

    conditions.push({
      OR: [
        { trackingNumber: contains },
        { manualReference: contains },
        { cargoDescription: contains },
        { originCity: contains },
        { destinationCity: contains },
        { sender: { name: contains } },
        { sender: { phone: contains } },
        { receiver: { name: contains } },
        { receiver: { phone: contains } },
        { packages: { some: { packageNumber: contains } } },
      ],
    });
  }

  const exact: Prisma.ShipmentWhereInput = {
    ...(filters.status && { status: filters.status }),
    ...(filters.recordStatus && { recordStatus: filters.recordStatus }),
    ...(filters.senderId && { senderId: filters.senderId }),
    ...(filters.receiverId && { receiverId: filters.receiverId }),
    ...(filters.originBranchId && { originBranchId: filters.originBranchId }),
    ...(filters.destinationBranchId && { destinationBranchId: filters.destinationBranchId }),
    ...(filters.currentBranchId && { currentBranchId: filters.currentBranchId }),
    ...(filters.serviceTypeId && { serviceTypeId: filters.serviceTypeId }),
    ...(filters.cargoMode && { cargoMode: filters.cargoMode }),
    ...((from || to) && {
      bookingDate: {
        ...(from && { gte: new Date(from) }),
        ...(to && { lte: new Date(to) }),
      },
    }),
  };

  conditions.push(exact);

  // overdue = expected date passed and the shipment is still open
  if (overdue !== undefined && String(overdue) === "true") {
    conditions.push({
      expectedDeliveryDate: { lt: new Date() },
      status: { notIn: TERMINAL_STATUSES },
      recordStatus: { not: ShipmentRecordStatus.DRAFT },
    });
  }

  const where: Prisma.ShipmentWhereInput = { AND: conditions };

  const orderBy =
    sortBy && sortOrder && SHIPMENT_SORTABLE_FIELDS.includes(sortBy)
      ? { [sortBy]: sortOrder }
      : { createdAt: "desc" as const };

  const [data, total] = await Promise.all([
    prisma.shipment.findMany({
      where,
      skip,
      take: limit,
      orderBy,
      include: listInclude,
    }),
    prisma.shipment.count({ where }),
  ]);

  return {
    meta: { page, limit, total },
    data: data.map((shipment) => viewFor(actor, shipment)),
  };
};

// ===============================
// GET BY ID
// ===============================

const getShipmentById = async (id: string, actor: Actor) => {
  const scope = await getActorScope(actor);

  const shipment = await prisma.shipment.findFirst({
    where: { AND: [{ id }, scope] },
    include: detailInclude,
  });

  if (!shipment) {
    throw new ApiError(httpStatus.NOT_FOUND, ShipmentMessages.NOT_FOUND);
  }

  return viewFor(actor, shipment);
};

// ===============================
// LOOKUP (scan screen): tracking number, manual reference or package barcode
// ===============================

const lookupShipment = async (code: string, actor: Actor) => {
  const value = code.trim().toUpperCase();
  const scope = await getActorScope(actor);

  const scannedPackage = await prisma.package.findUnique({
    where: { packageNumber: value },
    select: { shipmentId: true },
  });

  const shipment = await prisma.shipment.findFirst({
    where: {
      AND: [
        scope,
        {
          OR: [
            { trackingNumber: value },
            { manualReference: value },
            ...(scannedPackage ? [{ id: scannedPackage.shipmentId }] : []),
          ],
        },
      ],
    },
    include: {
      ...listInclude,
      packages: {
        select: { id: true, packageNumber: true, status: true, weight: true },
        orderBy: { packageNumber: "asc" as const },
      },
    },
  });

  if (!shipment) {
    throw new ApiError(httpStatus.NOT_FOUND, ShipmentMessages.NOT_FOUND);
  }

  return { ...shipment, matchedPackageNumber: scannedPackage ? value : null };
};

// ===============================
// UPDATE
// ===============================

const updateShipment = async (
  id: string,
  payload: TUpdateShipmentPayload,
  actor: Actor,
) => {
  if (payload.manualReference !== undefined && actor.role === UserRole.BRANCH_STAFF) {
    throw new ApiError(httpStatus.FORBIDDEN, ShipmentMessages.MANUAL_REF_FORBIDDEN);
  }

  return prisma.$transaction(async (tx) => {
    const old = await findAccessible(tx, id, actor);

    if (
      old.recordStatus === ShipmentRecordStatus.CANCELLED ||
      TERMINAL_STATUSES.includes(old.status)
    ) {
      throw new ApiError(httpStatus.BAD_REQUEST, ShipmentMessages.NOT_EDITABLE);
    }

    // confirmed or already moving: only a few fields can change
    const limited =
      old.recordStatus === ShipmentRecordStatus.CONFIRMED ||
      old.status !== ShipmentStatus.BOOKED;

    const allowed: readonly string[] = limited
      ? SHIPMENT_LIMITED_EDIT_FIELDS
      : SHIPMENT_FULL_EDIT_FIELDS;

    const rejected = Object.keys(payload).filter((key) => !allowed.includes(key));

    if (rejected.length > 0) {
      throw new ApiError(
        httpStatus.BAD_REQUEST,
        `${ShipmentMessages.EDIT_LOCKED}: ${rejected.join(", ")}`,
      );
    }

    // with package rows the totals are calculated, not typed
    if (payload.packageCount !== undefined || payload.totalWeight !== undefined) {
      const packageRows = await tx.package.count({ where: { shipmentId: id } });

      if (packageRows > 0) {
        throw new ApiError(httpStatus.BAD_REQUEST, ShipmentMessages.PACKAGES_CALCULATED);
      }
    }

    const data: Record<string, unknown> = {};

    for (const key of SHIPMENT_FULL_EDIT_FIELDS) {
      const value = (payload as Record<string, unknown>)[key];
      if (value === undefined) continue;

      if (value === null) {
        data[key] = null;
      } else if (typeof value === "string") {
        if (SHIPMENT_DATE_FIELDS.includes(key)) {
          data[key] = new Date(value);
        } else if (key === "currency") {
          data[key] = value.trim().toUpperCase();
        } else if (key === "manualReference") {
          data[key] = toNullable(value)?.toUpperCase() ?? null;
        } else if (SHIPMENT_NULLABLE_FIELDS.includes(key)) {
          data[key] = toNullable(value);
        } else {
          data[key] = value.trim();
        }
      } else {
        data[key] = value;
      }
    }

    // changed references must exist and be active
    if (typeof data.senderId === "string" && data.senderId !== old.senderId) {
      await assertCustomer(tx, data.senderId, ShipmentMessages.SENDER_NOT_FOUND);
    }

    if (typeof data.receiverId === "string" && data.receiverId !== old.receiverId) {
      await assertCustomer(tx, data.receiverId, ShipmentMessages.RECEIVER_NOT_FOUND);
    }

    if (typeof data.originBranchId === "string" && data.originBranchId !== old.originBranchId) {
      await assertBranch(tx, data.originBranchId);
    }

    if (
      typeof data.destinationBranchId === "string" &&
      data.destinationBranchId !== old.destinationBranchId
    ) {
      await assertBranch(tx, data.destinationBranchId);
    }

    if (typeof data.serviceTypeId === "string" && data.serviceTypeId !== old.serviceTypeId) {
      const serviceType = await assertServiceType(tx, data.serviceTypeId);

      // cargo mode follows the new service unless it was sent too
      if (data.cargoMode === undefined) data.cargoMode = serviceType.cargoMode;
    }

    if (typeof data.manualReference === "string" && data.manualReference !== old.manualReference) {
      const exists = await tx.shipment.findUnique({
        where: { manualReference: data.manualReference },
        select: { id: true },
      });

      if (exists) {
        throw new ApiError(httpStatus.CONFLICT, ShipmentMessages.MANUAL_REF_EXISTS);
      }
    }

    await tx.shipment.update({
      where: { id },
      data: data as Prisma.ShipmentUncheckedUpdateInput,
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
        entity: "Shipment",
        entityId: id,
        oldData: JSON.parse(JSON.stringify(oldData)) as Prisma.InputJsonValue,
        newData: JSON.parse(JSON.stringify(data)) as Prisma.InputJsonValue,
      },
    });

    return tx.shipment.findUniqueOrThrow({ where: { id }, include: detailInclude });
  });
};

// ===============================
// BOOK (DRAFT -> BOOKED)
// ===============================

const bookShipment = async (id: string, actor: Actor) => {
  return prisma.$transaction(async (tx) => {
    const shipment = await findAccessible(tx, id, actor);

    if (shipment.recordStatus !== ShipmentRecordStatus.DRAFT) {
      throw new ApiError(httpStatus.BAD_REQUEST, ShipmentMessages.ONLY_DRAFT_BOOK);
    }

    await tx.shipment.update({
      where: { id },
      data: {
        recordStatus: ShipmentRecordStatus.BOOKED,
        status: ShipmentStatus.BOOKED,
        currentBranchId: shipment.originBranchId,
      },
    });

    await tx.shipmentEvent.create({
      data: {
        shipmentId: id,
        status: ShipmentStatus.BOOKED,
        branchId: shipment.originBranchId,
        location: shipment.originCity,
        publicNote: "Shipment booked",
        isPublic: true,
        createdById: actor.id,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "BOOK",
        entity: "Shipment",
        entityId: id,
        oldData: { recordStatus: shipment.recordStatus },
        newData: { recordStatus: ShipmentRecordStatus.BOOKED },
      },
    });

    return tx.shipment.findUniqueOrThrow({ where: { id }, include: detailInclude });
  });
};

// ===============================
// CONFIRM (BOOKED -> CONFIRMED)
// ===============================

const confirmShipment = async (id: string, actor: Actor) => {
  return prisma.$transaction(async (tx) => {
    const shipment = await findAccessible(tx, id, actor);

    if (shipment.recordStatus !== ShipmentRecordStatus.BOOKED) {
      throw new ApiError(httpStatus.BAD_REQUEST, ShipmentMessages.ONLY_BOOKED_CONFIRM);
    }

    await tx.shipment.update({
      where: { id },
      data: { recordStatus: ShipmentRecordStatus.CONFIRMED },
    });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "CONFIRM",
        entity: "Shipment",
        entityId: id,
        oldData: { recordStatus: shipment.recordStatus },
        newData: { recordStatus: ShipmentRecordStatus.CONFIRMED },
      },
    });

    return tx.shipment.findUniqueOrThrow({ where: { id }, include: detailInclude });
  });
};

// ===============================
// CANCEL
// ===============================

const cancelShipment = async (
  id: string,
  payload: TCancelShipmentPayload,
  actor: Actor,
) => {
  return prisma.$transaction(async (tx) => {
    const shipment = await findAccessible(tx, id, actor);

    if (shipment.recordStatus === ShipmentRecordStatus.CANCELLED) {
      throw new ApiError(httpStatus.BAD_REQUEST, ShipmentMessages.ALREADY_CANCELLED);
    }

    if (TERMINAL_STATUSES.includes(shipment.status)) {
      throw new ApiError(httpStatus.BAD_REQUEST, ShipmentMessages.CANNOT_CANCEL);
    }

    const reason = payload.reason.trim();
    const wasDraft = shipment.recordStatus === ShipmentRecordStatus.DRAFT;

    await tx.shipment.update({
      where: { id },
      data: {
        recordStatus: ShipmentRecordStatus.CANCELLED,
        status: ShipmentStatus.CANCELLED,
        cancellationReason: reason,
      },
    });

    // drafts were never visible, so they get no tracking event
    if (!wasDraft) {
      await tx.shipmentEvent.create({
        data: {
          shipmentId: id,
          status: ShipmentStatus.CANCELLED,
          branchId: shipment.currentBranchId,
          notes: reason,
          publicNote: "Shipment cancelled",
          isPublic: true,
          createdById: actor.id,
        },
      });
    }

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "CANCEL",
        entity: "Shipment",
        entityId: id,
        oldData: { recordStatus: shipment.recordStatus, status: shipment.status },
        newData: { recordStatus: ShipmentRecordStatus.CANCELLED },
        reason,
      },
    });

    return tx.shipment.findUniqueOrThrow({ where: { id }, include: detailInclude });
  });
};

// ===============================
// STATUS UPDATE (adds a tracking event)
// ===============================

const updateShipmentStatus = async (
  id: string,
  payload: TUpdateShipmentStatusPayload,
  actor: Actor,
) => {
  if (payload.status === ShipmentStatus.CANCELLED) {
    throw new ApiError(httpStatus.BAD_REQUEST, ShipmentMessages.STATUS_CANCEL_ACTION);
  }

  if (payload.status === ShipmentStatus.BOOKED) {
    throw new ApiError(httpStatus.BAD_REQUEST, ShipmentMessages.STATUS_BOOKED_ACTION);
  }

  const eventTime = payload.eventTime ? new Date(payload.eventTime) : new Date();

  // small allowance for clock differences between devices
  if (eventTime.getTime() > Date.now() + 5 * 60 * 1000) {
    throw new ApiError(httpStatus.BAD_REQUEST, ShipmentMessages.FUTURE_EVENT);
  }

  return prisma.$transaction(async (tx) => {
    const shipment = await findAccessible(tx, id, actor);

    if (
      shipment.recordStatus === ShipmentRecordStatus.DRAFT ||
      shipment.recordStatus === ShipmentRecordStatus.CANCELLED
    ) {
      throw new ApiError(
        httpStatus.BAD_REQUEST,
        shipment.recordStatus === ShipmentRecordStatus.DRAFT
          ? ShipmentMessages.BOOK_FIRST
          : ShipmentMessages.ALREADY_CANCELLED,
      );
    }

    const history = await tx.shipmentEvent.findMany({
      where: { shipmentId: id },
      select: { status: true },
    });

    assertStatusTransition(
      shipment.status,
      payload.status,
      getReachedFlowIndex(history.map((item) => item.status)),
    );

    const branch = payload.branchId ? await assertBranch(tx, payload.branchId) : null;
    const branchId = branch?.id ?? shipment.currentBranchId;

    const event = await tx.shipmentEvent.create({
      data: {
        shipmentId: id,
        status: payload.status,
        branchId,
        location: toNullable(payload.location) ?? branch?.city ?? null,
        notes: toNullable(payload.notes),
        publicNote: toNullable(payload.publicNote),
        isPublic: payload.isPublic ?? true,
        eventTime,
        createdById: actor.id,
      },
    });

    const updated = await tx.shipment.update({
      where: { id },
      data: {
        status: payload.status,
        currentBranchId: branchId,
        ...(payload.status === ShipmentStatus.DELIVERED && { deliveredAt: eventTime }),
      },
      select: {
        id: true,
        trackingNumber: true,
        status: true,
        recordStatus: true,
        currentBranchId: true,
        deliveredAt: true,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "STATUS_CHANGE",
        entity: "Shipment",
        entityId: id,
        oldData: { status: shipment.status, currentBranchId: shipment.currentBranchId },
        newData: { status: payload.status, currentBranchId: branchId },
      },
    });

    return { shipment: updated, event };
  });
};

// ===============================
// DELETE (drafts only)
// ===============================

const deleteShipment = async (id: string, actor: Actor) => {
  return prisma.$transaction(async (tx) => {
    const shipment = await findAccessible(tx, id, actor);

    if (shipment.recordStatus !== ShipmentRecordStatus.DRAFT) {
      throw new ApiError(httpStatus.BAD_REQUEST, ShipmentMessages.ONLY_DRAFT_DELETE);
    }

    const [deliveries, invoices, payments] = await Promise.all([
      tx.delivery.count({ where: { shipmentId: id } }),
      tx.invoice.count({ where: { shipmentId: id } }),
      tx.payment.count({ where: { shipmentId: id } }),
    ]);

    if (deliveries + invoices + payments > 0) {
      throw new ApiError(httpStatus.CONFLICT, ShipmentMessages.IN_USE);
    }

    // packages, events, charges and transfers are removed with the shipment
    await tx.shipment.delete({ where: { id } });

    await tx.auditLog.create({
      data: {
        userId: actor.id,
        action: "DELETE",
        entity: "Shipment",
        entityId: id,
        oldData: {
          trackingNumber: shipment.trackingNumber,
          recordStatus: shipment.recordStatus,
        },
      },
    });

    return { id, message: ShipmentMessages.DELETED };
  });
};

export const ShipmentServices = {
  createShipment,
  getAllShipments,
  getShipmentById,
  lookupShipment,
  updateShipment,
  bookShipment,
  confirmShipment,
  cancelShipment,
  updateShipmentStatus,
  deleteShipment,
};
