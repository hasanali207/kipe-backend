import { ShipmentStatus } from "@prisma/client";
import { z } from "zod";
import { MAX_BULK_CODES } from "./shipmentEvent.constant";

// zod v4: use `error` (function or string) instead of required_error / errorMap
const stringField = (label: string) =>
  z.string({
    error: (issue) =>
      issue.input === undefined
        ? `${label} is required`
        : `${label} must be a string`,
  });

const optionalText = (max = 255) => z.string().trim().max(max).optional();

const dateString = (label: string) =>
  z
    .string({ error: `${label} must be a date` })
    .refine((value) => !Number.isNaN(Date.parse(value)), {
      error: `${label} must be a valid date`,
    });

const shipmentStatusSchema = z.enum(ShipmentStatus, {
  error: "Invalid shipment status",
});

const code = stringField("Code").trim().min(3, "Enter a tracking number or barcode").max(80);

// Same fields as a status update, used by the scan endpoints
const scanFields = {
  status: shipmentStatusSchema,
  branchId: z.string().trim().min(1).optional(),
  location: optionalText(120),
  notes: optionalText(500),
  publicNote: optionalText(255),
  isPublic: z.boolean({ error: "isPublic must be true or false" }).optional(),
  eventTime: dateString("Event time").optional(),
};

// ===============================
// CREATE (note-only event, the shipment status does not change)
// ===============================
export const createShipmentEventSchema = z.object({
  body: z.object({
    shipmentId: stringField("Shipment").trim().min(1, "Shipment is required"),
    branchId: z.string().trim().min(1).optional(),
    location: optionalText(120),
    notes: optionalText(500),
    publicNote: optionalText(255),
    isPublic: z.boolean({ error: "isPublic must be true or false" }).optional(),
    eventTime: dateString("Event time").optional(),
  }),
});

// ===============================
// GET ALL (query)
// ===============================
export const getAllShipmentEventsSchema = z.object({
  query: z.object({
    searchTerm: z.string().optional(),
    shipmentId: z.string().optional(),
    status: shipmentStatusSchema.optional(),
    branchId: z.string().optional(),
    isPublic: z
      .enum(["true", "false"], { error: "isPublic must be true or false" })
      .optional(),
    from: dateString("from").optional(),
    to: dateString("to").optional(),
    page: z.string().regex(/^\d+$/, "page must be a number").optional(),
    limit: z.string().regex(/^\d+$/, "limit must be a number").optional(),
    sortBy: z.string().optional(),
    sortOrder: z
      .enum(["asc", "desc"], { error: "sortOrder must be asc or desc" })
      .optional(),
  }),
});

// ===============================
// GET BY ID (params)
// ===============================
export const shipmentEventIdParamSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Event id is required"),
  }),
});

// ===============================
// UPDATE (wording and visibility only)
// ===============================
export const updateShipmentEventSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Event id is required"),
  }),
  body: z
    .object({
      notes: optionalText(500),
      publicNote: optionalText(255),
      location: optionalText(120),
      isPublic: z.boolean({ error: "isPublic must be true or false" }).optional(),
    })
    .refine((body) => Object.keys(body).length > 0, {
      error: "At least one field is required to update",
    }),
});

// ===============================
// SCAN (one code) and BULK SCAN (many codes, same status)
// ===============================
export const scanShipmentSchema = z.object({
  body: z.object({
    code,
    ...scanFields,
  }),
});

export const bulkScanSchema = z.object({
  body: z.object({
    codes: z
      .array(code)
      .min(1, "Add at least one code")
      .max(MAX_BULK_CODES, `At most ${MAX_BULK_CODES} codes at once`),
    ...scanFields,
  }),
});

export type TCreateShipmentEventPayload = z.infer<
  typeof createShipmentEventSchema
>["body"];
export type TUpdateShipmentEventPayload = z.infer<
  typeof updateShipmentEventSchema
>["body"];
export type TScanShipmentPayload = z.infer<typeof scanShipmentSchema>["body"];
export type TBulkScanPayload = z.infer<typeof bulkScanSchema>["body"];
