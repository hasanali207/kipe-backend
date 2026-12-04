import { PackageStatus } from "@prisma/client";
import { z } from "zod";
import { MAX_PACKAGE_COPIES } from "./package.constant";

// zod v4: use `error` (function or string) instead of required_error / errorMap
const stringField = (label: string) =>
  z.string({
    error: (issue) =>
      issue.input === undefined
        ? `${label} is required`
        : `${label} must be a string`,
  });

const optionalText = (max = 255) => z.string().trim().max(max).optional();

const measure = (label: string, max = 1000000) =>
  z
    .number({ error: `${label} must be a number` })
    .min(0, `${label} cannot be negative`)
    .max(max, `${label} is too large`);

const quantity = z
  .number({ error: "Quantity must be a number" })
  .int("Quantity must be a whole number")
  .min(1, "Quantity must be at least 1")
  .max(100000, "Quantity is too large");

const packageStatusSchema = z.enum(PackageStatus, {
  error: "status must be NORMAL, DAMAGED, MISSING or REPACKED",
});

const pageQuery = {
  page: z.string().regex(/^\d+$/, "page must be a number").optional(),
  limit: z.string().regex(/^\d+$/, "limit must be a number").optional(),
};

// ===============================
// CREATE (one package, or several identical ones with `copies`)
// ===============================
export const createPackageSchema = z.object({
  body: z.object({
    shipmentId: stringField("Shipment").trim().min(1, "Shipment is required"),
    packageType: optionalText(60),
    quantity: quantity.optional(),
    weight: measure("Weight"),
    length: measure("Length", 100000).optional(),
    width: measure("Width", 100000).optional(),
    height: measure("Height", 100000).optional(),
    contentsDescription: optionalText(255),
    locationId: z.string().trim().min(1).optional(),
    copies: z
      .number({ error: "Copies must be a number" })
      .int("Copies must be a whole number")
      .min(1, "Copies must be at least 1")
      .max(MAX_PACKAGE_COPIES, `At most ${MAX_PACKAGE_COPIES} copies at once`)
      .optional(),
  }),
});

// ===============================
// GET ALL (query)
// ===============================
export const getAllPackagesSchema = z.object({
  query: z.object({
    searchTerm: z.string().optional(),
    shipmentId: z.string().optional(),
    status: packageStatusSchema.optional(),
    locationId: z.string().optional(),
    branchId: z.string().optional(),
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
export const packageIdParamSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Package id is required"),
  }),
});

// ===============================
// LOOKUP by barcode
// ===============================
export const packageLookupSchema = z.object({
  params: z.object({
    code: z.string().trim().min(3, "Enter a package barcode"),
  }),
});

// ===============================
// UPDATE
// ===============================
export const updatePackageSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Package id is required"),
  }),
  body: z
    .object({
      packageType: optionalText(60),
      quantity: quantity.optional(),
      weight: measure("Weight").optional(),
      // null clears the value
      length: measure("Length", 100000).nullable().optional(),
      width: measure("Width", 100000).nullable().optional(),
      height: measure("Height", 100000).nullable().optional(),
      contentsDescription: optionalText(255),
    })
    .refine((body) => Object.keys(body).length > 0, {
      error: "At least one field is required to update",
    }),
});

// ===============================
// MOVE (store in / remove from a warehouse location)
// ===============================
export const movePackageSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Package id is required"),
  }),
  body: z.object({
    // null removes the package from its current location
    locationId: z.string().trim().min(1, "locationId is required").nullable(),
  }),
});

// ===============================
// EXCEPTION (damaged / missing / repacked, or NORMAL = resolved)
// ===============================
export const packageExceptionSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Package id is required"),
  }),
  body: z.object({
    type: packageStatusSchema,
    description: optionalText(500),
  }),
});

export type TCreatePackagePayload = z.infer<typeof createPackageSchema>["body"];
export type TUpdatePackagePayload = z.infer<typeof updatePackageSchema>["body"];
export type TMovePackagePayload = z.infer<typeof movePackageSchema>["body"];
export type TPackageExceptionPayload = z.infer<
  typeof packageExceptionSchema
>["body"];
