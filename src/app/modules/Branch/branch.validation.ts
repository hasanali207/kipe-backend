import { BranchType } from "@prisma/client";
import { z } from "zod";

// zod v4: use `error` (function or string) instead of required_error / errorMap
const stringField = (label: string) =>
  z.string({
    error: (issue) =>
      issue.input === undefined
        ? `${label} is required`
        : `${label} must be a string`,
  });

const codeSchema = stringField("Branch code")
  .trim()
  .min(2, "Branch code must be at least 2 characters")
  .max(20, "Branch code must be at most 20 characters")
  .regex(
    /^[A-Za-z0-9_-]+$/,
    "Branch code can contain only letters, numbers, - and _",
  );

const requiredText = (label: string, max = 120) =>
  stringField(label)
    .trim()
    .min(2, `${label} must be at least 2 characters`)
    .max(max, `${label} must be at most ${max} characters`);

const optionalText = (max = 255) => z.string().trim().max(max).optional();

const optionalEmail = z
  .string()
  .trim()
  .email("Invalid email address")
  .optional()
  .or(z.literal(""));

const branchTypeSchema = z.enum(BranchType, {
  error: "type must be BRANCH, HUB or WAREHOUSE",
});

// ===============================
// CREATE
// ===============================
export const createBranchSchema = z.object({
  body: z.object({
    code: codeSchema,
    name: requiredText("Name"),
    type: branchTypeSchema.optional(),
    country: requiredText("Country", 80),
    city: requiredText("City", 80),
    address: optionalText(255),
    phone: optionalText(30),
    email: optionalEmail,
    contactPerson: optionalText(120),
  }),
});

// ===============================
// GET ALL (query)
// ===============================
export const getAllBranchesSchema = z.object({
  query: z.object({
    searchTerm: z.string().optional(),
    type: branchTypeSchema.optional(),
    country: z.string().optional(),
    city: z.string().optional(),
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
export const branchIdParamSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Branch id is required"),
  }),
});

// ===============================
// UPDATE
// ===============================
export const updateBranchSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Branch id is required"),
  }),
  body: z
    .object({
      code: codeSchema.optional(),
      name: requiredText("Name").optional(),
      type: branchTypeSchema.optional(),
      country: requiredText("Country", 80).optional(),
      city: requiredText("City", 80).optional(),
      address: optionalText(255),
      phone: optionalText(30),
      email: optionalEmail,
      contactPerson: optionalText(120),
      isActive: z
        .boolean({ error: "isActive must be true or false" })
        .optional(),
    })
    .refine((body) => Object.keys(body).length > 0, {
      error: "At least one field is required to update",
    }),
});

export type TCreateBranchPayload = z.infer<typeof createBranchSchema>["body"];
export type TUpdateBranchPayload = z.infer<typeof updateBranchSchema>["body"];
