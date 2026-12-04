import { z } from "zod";

// zod v4: use `error` (function or string) instead of required_error / errorMap
const stringField = (label: string) =>
  z.string({
    error: (issue) =>
      issue.input === undefined
        ? `${label} is required`
        : `${label} must be a string`,
  });

const codeSchema = stringField("Location code")
  .trim()
  .min(1, "Location code is required")
  .max(30, "Location code must be at most 30 characters")
  .regex(
    /^[A-Za-z0-9_-]+$/,
    "Location code can contain only letters, numbers, - and _",
  );

const optionalDescription = z
  .string()
  .trim()
  .max(255, "Description must be at most 255 characters")
  .optional();

// ===============================
// CREATE
// ===============================
export const createWarehouseLocationSchema = z.object({
  body: z.object({
    branchId: stringField("branchId").trim().min(1, "branchId is required"),
    code: codeSchema,
    description: optionalDescription,
  }),
});

// ===============================
// GET ALL (query)
// ===============================
export const getAllWarehouseLocationsSchema = z.object({
  query: z.object({
    searchTerm: z.string().optional(),
    branchId: z.string().optional(),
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
export const warehouseLocationIdParamSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Warehouse location id is required"),
  }),
});

// ===============================
// UPDATE
// ===============================
export const updateWarehouseLocationSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Warehouse location id is required"),
  }),
  body: z
    .object({
      code: codeSchema.optional(),
      description: optionalDescription,
      isActive: z.boolean({ error: "isActive must be true or false" }).optional(),
    })
    .refine((body) => Object.keys(body).length > 0, {
      error: "At least one field is required to update",
    }),
});

export type TCreateWarehouseLocationPayload = z.infer<
  typeof createWarehouseLocationSchema
>["body"];
export type TUpdateWarehouseLocationPayload = z.infer<
  typeof updateWarehouseLocationSchema
>["body"];
