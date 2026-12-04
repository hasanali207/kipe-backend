import { ChargeType } from "@prisma/client";
import { z } from "zod";

// zod v4: use `error` (function or string) instead of required_error / errorMap
const stringField = (label: string) =>
  z.string({
    error: (issue) =>
      issue.input === undefined
        ? `${label} is required`
        : `${label} must be a string`,
  });

const chargeTypeSchema = z.enum(ChargeType, {
  error: "type must be FREIGHT, HANDLING, PACKAGING, INSURANCE or OTHER",
});

// Money columns are Decimal(14,2): send numbers, not strings
const amount = z
  .number({ error: "Amount must be a number" })
  .min(0, "Amount cannot be negative")
  .max(999999999999.99, "Amount is too large");

const optionalDescription = z.string().trim().max(255, "Description must be at most 255 characters").optional();

// ===============================
// CREATE
// ===============================
export const createChargeSchema = z.object({
  body: z.object({
    shipmentId: stringField("Shipment").trim().min(1, "Shipment is required"),
    type: chargeTypeSchema,
    description: optionalDescription,
    amount,
  }),
});

// ===============================
// GET ALL (query)
// ===============================
export const getAllChargesSchema = z.object({
  query: z.object({
    searchTerm: z.string().optional(),
    shipmentId: z.string().optional(),
    type: chargeTypeSchema.optional(),
    page: z.string().regex(/^\d+$/, "page must be a number").optional(),
    limit: z.string().regex(/^\d+$/, "limit must be a number").optional(),
    sortBy: z.string().optional(),
    sortOrder: z
      .enum(["asc", "desc"], { error: "sortOrder must be asc or desc" })
      .optional(),
  }),
});

// ===============================
// GET BY ID / DELETE (params)
// ===============================
export const chargeIdParamSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Charge id is required"),
  }),
});

// ===============================
// UPDATE
// ===============================
export const updateChargeSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Charge id is required"),
  }),
  body: z
    .object({
      type: chargeTypeSchema.optional(),
      description: optionalDescription,
      amount: amount.optional(),
    })
    .refine((body) => Object.keys(body).length > 0, {
      error: "At least one field is required to update",
    }),
});

// ===============================
// APPLY SERVICE PRICING (freight + handling + insurance from the service type)
// ===============================
export const applyServicePricingSchema = z.object({
  body: z.object({
    shipmentId: stringField("Shipment").trim().min(1, "Shipment is required"),
    // true = delete the existing freight / handling / insurance charges first
    replaceExisting: z.boolean({ error: "replaceExisting must be true or false" }).optional(),
  }),
});

export type TCreateChargePayload = z.infer<typeof createChargeSchema>["body"];
export type TUpdateChargePayload = z.infer<typeof updateChargeSchema>["body"];
export type TApplyServicePricingPayload = z.infer<typeof applyServicePricingSchema>["body"];
