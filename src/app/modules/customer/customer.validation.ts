import { z } from "zod";

// zod v4: use `error` (function or string) instead of required_error / errorMap
const stringField = (label: string) =>
  z.string({
    error: (issue) =>
      issue.input === undefined
        ? `${label} is required`
        : `${label} must be a string`,
  });

const requiredText = (label: string, min = 2, max = 120) =>
  stringField(label)
    .trim()
    .min(min, `${label} must be at least ${min} characters`)
    .max(max, `${label} must be at most ${max} characters`);

const optionalText = (max = 255) => z.string().trim().max(max).optional();

const optionalEmail = z
  .string()
  .trim()
  .email("Invalid email address")
  .optional()
  .or(z.literal(""));

const booleanField = (label: string) =>
  z.boolean({ error: `${label} must be true or false` });

const pageQuery = {
  page: z.string().regex(/^\d+$/, "page must be a number").optional(),
  limit: z.string().regex(/^\d+$/, "limit must be a number").optional(),
};

// ===============================
// CREATE
// ===============================
export const createCustomerSchema = z.object({
  body: z.object({
    name: requiredText("Name"),
    companyName: optionalText(120),
    phone: requiredText("Phone", 5, 30),
    whatsapp: optionalText(30),
    email: optionalEmail,
    country: optionalText(80),
    city: optionalText(80),
    address: optionalText(255),
    notes: optionalText(1000),
    isFrequent: booleanField("isFrequent").optional(),
  }),
});

// ===============================
// GET ALL (query)
// ===============================
export const getAllCustomersSchema = z.object({
  query: z.object({
    searchTerm: z.string().optional(),
    country: z.string().optional(),
    city: z.string().optional(),
    isFrequent: z
      .enum(["true", "false"], { error: "isFrequent must be true or false" })
      .optional(),
    isActive: z
      .enum(["true", "false"], { error: "isActive must be true or false" })
      .optional(),
    ...pageQuery,
    sortBy: z.string().optional(),
    sortOrder: z
      .enum(["asc", "desc"], { error: "sortOrder must be asc or desc" })
      .optional(),
  }),
});

// ===============================
// GET BY ID / DELETE (params)
// ===============================
export const customerIdParamSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Customer id is required"),
  }),
});

// ===============================
// SHIPMENT HISTORY
// ===============================
export const customerShipmentsSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Customer id is required"),
  }),
  query: z.object({
    ...pageQuery,
  }),
});

// ===============================
// UPDATE
// ===============================
export const updateCustomerSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Customer id is required"),
  }),
  body: z
    .object({
      name: requiredText("Name").optional(),
      companyName: optionalText(120),
      phone: requiredText("Phone", 5, 30).optional(),
      whatsapp: optionalText(30),
      email: optionalEmail,
      country: optionalText(80),
      city: optionalText(80),
      address: optionalText(255),
      notes: optionalText(1000),
      isFrequent: booleanField("isFrequent").optional(),
      isActive: booleanField("isActive").optional(),
    })
    .refine((body) => Object.keys(body).length > 0, {
      error: "At least one field is required to update",
    }),
});

export type TCreateCustomerPayload = z.infer<
  typeof createCustomerSchema
>["body"];
export type TUpdateCustomerPayload = z.infer<
  typeof updateCustomerSchema
>["body"];
