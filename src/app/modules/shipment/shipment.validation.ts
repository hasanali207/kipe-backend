import { CargoMode, ShipmentRecordStatus, ShipmentStatus } from "@prisma/client";
import { z } from "zod";

// zod v4: use `error` (function or string) instead of required_error / errorMap
const stringField = (label: string) =>
  z.string({
    error: (issue) =>
      issue.input === undefined
        ? `${label} is required`
        : `${label} must be a string`,
  });

const idField = (label: string) =>
  stringField(label).trim().min(1, `${label} is required`);

const requiredText = (label: string, min: number, max: number) =>
  stringField(label)
    .trim()
    .min(min, `${label} must be at least ${min} characters`)
    .max(max, `${label} must be at most ${max} characters`);

const optionalText = (max = 255) => z.string().trim().max(max).optional();

const dateString = (label: string) =>
  z
    .string({ error: `${label} must be a date` })
    .refine((value) => !Number.isNaN(Date.parse(value)), {
      error: `${label} must be a valid date`,
    });

const quantity = (label: string, max = 999999999) =>
  z
    .number({ error: `${label} must be a number` })
    .min(0, `${label} cannot be negative`)
    .max(max, `${label} is too large`);

const currency = z
  .string({ error: "Currency must be a string" })
  .trim()
  .regex(/^[A-Za-z]{3}$/, "Currency must be a 3-letter code, e.g. USD");

const cargoModeSchema = z.enum(CargoMode, {
  error: "cargoMode must be AIR, SEA, ROAD or MULTIMODAL",
});

const shipmentStatusSchema = z.enum(ShipmentStatus, {
  error: "Invalid shipment status",
});

const recordStatusSchema = z.enum(ShipmentRecordStatus, {
  error: "recordStatus must be DRAFT, BOOKED, CONFIRMED or CANCELLED",
});

const manualReference = z
  .string()
  .trim()
  .max(50, "Manual reference must be at most 50 characters")
  .regex(/^[A-Za-z0-9_\-/.]*$/, "Manual reference has invalid characters");

// One package row = one barcode label
const packageInput = z.object({
  packageType: optionalText(60),
  quantity: z
    .number({ error: "Package quantity must be a number" })
    .int("Package quantity must be a whole number")
    .min(1, "Package quantity must be at least 1")
    .max(100000)
    .optional(),
  weight: quantity("Package weight", 1000000),
  length: quantity("Length", 100000).optional(),
  width: quantity("Width", 100000).optional(),
  height: quantity("Height", 100000).optional(),
  contentsDescription: optionalText(255),
});

const pageQuery = {
  page: z.string().regex(/^\d+$/, "page must be a number").optional(),
  limit: z.string().regex(/^\d+$/, "limit must be a number").optional(),
};

// ===============================
// CREATE
// ===============================
export const createShipmentSchema = z.object({
  body: z.object({
    senderId: idField("Sender"),
    receiverId: idField("Receiver"),
    originBranchId: z.string().trim().min(1).optional(),
    destinationBranchId: z.string().trim().min(1).optional(),
    originCountry: optionalText(80),
    originCity: optionalText(80),
    destinationCountry: optionalText(80),
    destinationCity: optionalText(80),
    pickupAddress: optionalText(255),
    deliveryAddress: optionalText(255),
    serviceTypeId: idField("Service type"),
    cargoMode: cargoModeSchema.optional(),
    bookingDate: dateString("Booking date").optional(),
    expectedDeliveryDate: dateString("Expected delivery date").optional(),
    cargoDescription: requiredText("Cargo description", 2, 500),
    // either send packages[] (count and weight are calculated) ...
    packages: z.array(packageInput).max(100, "At most 100 packages").optional(),
    // ... or the totals directly
    packageCount: z
      .number({ error: "Package count must be a number" })
      .int("Package count must be a whole number")
      .min(1, "Package count must be at least 1")
      .max(100000)
      .optional(),
    totalWeight: quantity("Total weight", 1000000).optional(),
    length: quantity("Length", 100000).optional(),
    width: quantity("Width", 100000).optional(),
    height: quantity("Height", 100000).optional(),
    declaredValue: quantity("Declared value", 999999999999.99).optional(),
    currency: currency.optional(),
    handlingInstructions: optionalText(500),
    internalNotes: optionalText(1000),
    manualReference: manualReference.optional(),
    // true = save as DRAFT (not booked, hidden from tracking)
    saveAsDraft: z.boolean({ error: "saveAsDraft must be true or false" }).optional(),
    idempotencyKey: z.string().trim().min(8).max(100).optional(),
  }),
});

// ===============================
// GET ALL (query)
// ===============================
export const getAllShipmentsSchema = z.object({
  query: z.object({
    searchTerm: z.string().optional(),
    status: shipmentStatusSchema.optional(),
    recordStatus: recordStatusSchema.optional(),
    senderId: z.string().optional(),
    receiverId: z.string().optional(),
    originBranchId: z.string().optional(),
    destinationBranchId: z.string().optional(),
    currentBranchId: z.string().optional(),
    serviceTypeId: z.string().optional(),
    cargoMode: cargoModeSchema.optional(),
    from: dateString("from").optional(),
    to: dateString("to").optional(),
    overdue: z
      .enum(["true", "false"], { error: "overdue must be true or false" })
      .optional(),
    ...pageQuery,
    sortBy: z.string().optional(),
    sortOrder: z
      .enum(["asc", "desc"], { error: "sortOrder must be asc or desc" })
      .optional(),
  }),
});

// ===============================
// GET BY ID / DELETE / BOOK / CONFIRM (params)
// ===============================
export const shipmentIdParamSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Shipment id is required"),
  }),
});

// ===============================
// LOOKUP by tracking number / manual reference / package barcode
// ===============================
export const shipmentLookupSchema = z.object({
  params: z.object({
    code: z.string().trim().min(3, "Enter a tracking number or barcode"),
  }),
});

// ===============================
// UPDATE
// ===============================
export const updateShipmentSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Shipment id is required"),
  }),
  body: z
    .object({
      senderId: idField("Sender").optional(),
      receiverId: idField("Receiver").optional(),
      // null clears the value
      originBranchId: z.string().trim().min(1).nullable().optional(),
      destinationBranchId: z.string().trim().min(1).nullable().optional(),
      originCountry: optionalText(80),
      originCity: requiredText("Origin city", 2, 80).optional(),
      destinationCountry: optionalText(80),
      destinationCity: requiredText("Destination city", 2, 80).optional(),
      pickupAddress: optionalText(255),
      deliveryAddress: requiredText("Delivery address", 3, 255).optional(),
      serviceTypeId: idField("Service type").optional(),
      cargoMode: cargoModeSchema.optional(),
      bookingDate: dateString("Booking date").optional(),
      expectedDeliveryDate: dateString("Expected delivery date")
        .nullable()
        .optional(),
      cargoDescription: requiredText("Cargo description", 2, 500).optional(),
      packageCount: z
        .number({ error: "Package count must be a number" })
        .int("Package count must be a whole number")
        .min(1, "Package count must be at least 1")
        .max(100000)
        .optional(),
      totalWeight: quantity("Total weight", 1000000).optional(),
      length: quantity("Length", 100000).nullable().optional(),
      width: quantity("Width", 100000).nullable().optional(),
      height: quantity("Height", 100000).nullable().optional(),
      declaredValue: quantity("Declared value", 999999999999.99)
        .nullable()
        .optional(),
      currency: currency.optional(),
      handlingInstructions: optionalText(500),
      internalNotes: optionalText(1000),
      manualReference: manualReference.optional(),
    })
    .refine((body) => Object.keys(body).length > 0, {
      error: "At least one field is required to update",
    }),
});

// ===============================
// STATUS UPDATE (creates a tracking event)
// ===============================
export const updateShipmentStatusSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Shipment id is required"),
  }),
  body: z.object({
    status: shipmentStatusSchema,
    branchId: z.string().trim().min(1).optional(),
    location: optionalText(120),
    notes: optionalText(500),
    publicNote: optionalText(255),
    isPublic: z.boolean({ error: "isPublic must be true or false" }).optional(),
    eventTime: dateString("Event time").optional(),
  }),
});

// ===============================
// CANCEL
// ===============================
export const cancelShipmentSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Shipment id is required"),
  }),
  body: z.object({
    reason: requiredText("Cancellation reason", 3, 255),
  }),
});

export type TCreateShipmentPayload = z.infer<typeof createShipmentSchema>["body"];
export type TUpdateShipmentPayload = z.infer<typeof updateShipmentSchema>["body"];
export type TUpdateShipmentStatusPayload = z.infer<
  typeof updateShipmentStatusSchema
>["body"];
export type TCancelShipmentPayload = z.infer<typeof cancelShipmentSchema>["body"];
