import { AttemptStatus, DeliveryStatus } from "@prisma/client";
import { z } from "zod";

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

const optionalUrl = (label: string) =>
  z
    .string()
    .trim()
    .url(`${label} must be a valid URL (https://...)`)
    .max(500, `${label} is too long`)
    .optional()
    .or(z.literal(""));

const deliveryStatusSchema = z.enum(DeliveryStatus, {
  error: "status must be ASSIGNED, OUT_FOR_DELIVERY, DELIVERED, FAILED or CANCELLED",
});

const pageQuery = {
  page: z.string().regex(/^\d+$/, "page must be a number").optional(),
  limit: z.string().regex(/^\d+$/, "limit must be a number").optional(),
};

// ===============================
// CREATE (assign a delivery)
// ===============================
export const createDeliverySchema = z.object({
  body: z
    .object({
      shipmentId: stringField("Shipment").trim().min(1, "Shipment is required"),
      assignedToId: z.string().trim().min(1).optional(),
      partnerName: optionalText(120),
      vehicle: optionalText(60),
      plannedDate: dateString("Planned date").optional(),
      notes: optionalText(500),
    })
    .refine((body) => Boolean(body.assignedToId?.trim() || body.partnerName?.trim()), {
      error: "Assign a delivery staff member or enter a delivery partner",
    }),
});

// ===============================
// GET ALL (query)
// ===============================
export const getAllDeliveriesSchema = z.object({
  query: z.object({
    searchTerm: z.string().optional(),
    shipmentId: z.string().optional(),
    status: deliveryStatusSchema.optional(),
    assignedToId: z.string().optional(),
    from: dateString("from").optional(),
    to: dateString("to").optional(),
    ...pageQuery,
    sortBy: z.string().optional(),
    sortOrder: z
      .enum(["asc", "desc"], { error: "sortOrder must be asc or desc" })
      .optional(),
  }),
});

// ===============================
// GET BY ID / START / DELETE (params)
// ===============================
export const deliveryIdParamSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Delivery id is required"),
  }),
});

// ===============================
// DRIVERS (delivery staff dropdown)
// ===============================
export const getDriversSchema = z.object({
  query: z.object({
    searchTerm: z.string().optional(),
  }),
});

// ===============================
// UPDATE
// ===============================
export const updateDeliverySchema = z.object({
  params: z.object({
    id: z.string().min(1, "Delivery id is required"),
  }),
  body: z
    .object({
      // null clears the value
      assignedToId: z.string().trim().min(1).nullable().optional(),
      partnerName: optionalText(120),
      vehicle: optionalText(60),
      plannedDate: dateString("Planned date").nullable().optional(),
      notes: optionalText(500),
    })
    .refine((body) => Object.keys(body).length > 0, {
      error: "At least one field is required to update",
    }),
});

// ===============================
// ATTEMPT (success with proof of delivery, or failure with a reason)
// Proof is optional: signature / photo are links, GPS needs the device's permission.
// ===============================
export const deliveryAttemptSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Delivery id is required"),
  }),
  body: z
    .object({
      status: z.enum(AttemptStatus, { error: "status must be SUCCESS or FAILED" }),
      failureReason: optionalText(255),
      recipientName: optionalText(120),
      signatureUrl: optionalUrl("Signature URL"),
      photoUrl: optionalUrl("Photo URL"),
      latitude: z
        .number({ error: "Latitude must be a number" })
        .min(-90, "Latitude must be between -90 and 90")
        .max(90, "Latitude must be between -90 and 90")
        .optional(),
      longitude: z
        .number({ error: "Longitude must be a number" })
        .min(-180, "Longitude must be between -180 and 180")
        .max(180, "Longitude must be between -180 and 180")
        .optional(),
      notes: optionalText(500),
      attemptedAt: dateString("Attempt time").optional(),
    })
    .refine((body) => body.status !== AttemptStatus.SUCCESS || Boolean(body.recipientName?.trim()), {
      error: "Recipient name is required for a successful delivery",
    })
    .refine((body) => body.status !== AttemptStatus.FAILED || (body.failureReason?.trim().length ?? 0) >= 3, {
      error: "A failed delivery needs a reason (at least 3 characters)",
    })
    .refine((body) => (body.latitude === undefined) === (body.longitude === undefined), {
      error: "Send both latitude and longitude, or neither",
    }),
});

// ===============================
// CANCEL
// ===============================
export const cancelDeliverySchema = z.object({
  params: z.object({
    id: z.string().min(1, "Delivery id is required"),
  }),
  body: z.object({
    reason: stringField("Reason")
      .trim()
      .min(3, "Reason must be at least 3 characters")
      .max(255, "Reason must be at most 255 characters"),
  }),
});

export type TCreateDeliveryPayload = z.infer<typeof createDeliverySchema>["body"];
export type TUpdateDeliveryPayload = z.infer<typeof updateDeliverySchema>["body"];
export type TDeliveryAttemptPayload = z.infer<typeof deliveryAttemptSchema>["body"];
export type TCancelDeliveryPayload = z.infer<typeof cancelDeliverySchema>["body"];
