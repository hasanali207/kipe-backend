import { CargoMode, PricingType } from "@prisma/client";
import { z } from "zod";

// zod v4: use `error` (function or string) instead of required_error / errorMap
const stringField = (label: string) =>
  z.string({
    error: (issue) =>
      issue.input === undefined
        ? `${label} is required`
        : `${label} must be a string`,
  });

const codeSchema = stringField("Service code")
  .trim()
  .min(2, "Service code must be at least 2 characters")
  .max(20, "Service code must be at most 20 characters")
  .regex(
    /^[A-Za-z0-9_-]+$/,
    "Service code can contain only letters, numbers, - and _",
  );

const nameSchema = stringField("Name")
  .trim()
  .min(2, "Name must be at least 2 characters")
  .max(120, "Name must be at most 120 characters");

const optionalDescription = z
  .string()
  .trim()
  .max(500, "Description must be at most 500 characters")
  .optional();

// Money columns are Decimal(14,2): send numbers, not strings
const money = (label: string) =>
  z
    .number({ error: `${label} must be a number` })
    .min(0, `${label} cannot be negative`)
    .max(999999999999.99, `${label} is too large`);

// Decimal(6,3): percent between 0 and 100
const insuranceRate = z
  .number({ error: "Insurance rate must be a number" })
  .min(0, "Insurance rate cannot be negative")
  .max(100, "Insurance rate cannot be more than 100");

const estimatedDays = z
  .number({ error: "Estimated days must be a number" })
  .int("Estimated days must be a whole number")
  .min(1, "Estimated days must be at least 1")
  .max(365, "Estimated days must be at most 365");

const cargoModeSchema = z.enum(CargoMode, {
  error: "cargoMode must be AIR, SEA, ROAD or MULTIMODAL",
});

const pricingTypeSchema = z.enum(PricingType, {
  error: "pricingType must be FLAT or WEIGHT_BASED",
});

// ===============================
// CREATE
// ===============================
export const createServiceTypeSchema = z.object({
  body: z.object({
    code: codeSchema,
    name: nameSchema,
    description: optionalDescription,
    cargoMode: cargoModeSchema.optional(),
    pricingType: pricingTypeSchema.optional(),
    baseCharge: money("Base charge").optional(),
    perKgRate: money("Per-kg rate").optional(),
    minCharge: money("Minimum charge").optional(),
    handlingFee: money("Handling fee").optional(),
    insuranceRatePercent: insuranceRate.optional(),
    estimatedDays: estimatedDays.optional(),
  }),
});

// ===============================
// GET ALL (query)
// ===============================
export const getAllServiceTypesSchema = z.object({
  query: z.object({
    searchTerm: z.string().optional(),
    cargoMode: cargoModeSchema.optional(),
    pricingType: pricingTypeSchema.optional(),
    isActive: z
      .enum(["true", "false"], { error: "isActive must be true or false" })
      .optional(),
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
export const serviceTypeIdParamSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Service type id is required"),
  }),
});

// ===============================
// UPDATE
// ===============================
export const updateServiceTypeSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Service type id is required"),
  }),
  body: z
    .object({
      code: codeSchema.optional(),
      name: nameSchema.optional(),
      description: optionalDescription,
      cargoMode: cargoModeSchema.optional(),
      pricingType: pricingTypeSchema.optional(),
      baseCharge: money("Base charge").optional(),
      perKgRate: money("Per-kg rate").optional(),
      minCharge: money("Minimum charge").optional(),
      handlingFee: money("Handling fee").optional(),
      insuranceRatePercent: insuranceRate.optional(),
      // null clears the value
      estimatedDays: estimatedDays.nullable().optional(),
      isActive: z.boolean({ error: "isActive must be true or false" }).optional(),
    })
    .refine((body) => Object.keys(body).length > 0, {
      error: "At least one field is required to update",
    }),
});

// ===============================
// CALCULATE CHARGE
// ===============================
export const calculateChargeSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Service type id is required"),
  }),
  body: z.object({
    weight: money("Weight"),
    declaredValue: money("Declared value").optional(),
  }),
});

export type TCreateServiceTypePayload = z.infer<
  typeof createServiceTypeSchema
>["body"];
export type TUpdateServiceTypePayload = z.infer<
  typeof updateServiceTypeSchema
>["body"];
export type TCalculateChargePayload = z.infer<
  typeof calculateChargeSchema
>["body"];
