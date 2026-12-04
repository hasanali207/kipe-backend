import { z } from "zod";

const hexColor = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, "Color must look like #22C55E")
  .optional()
  .or(z.literal(""));

const booleanField = (label: string) =>
  z.boolean({ error: `${label} must be true or false` });

// ===============================
// GET ALL (query)
// ===============================
export const getAllStatusSettingsSchema = z.object({
  query: z.object({
    searchTerm: z.string().optional(),
    isActive: z
      .enum(["true", "false"], { error: "isActive must be true or false" })
      .optional(),
    isException: z
      .enum(["true", "false"], { error: "isException must be true or false" })
      .optional(),
  }),
});

// ===============================
// GET BY ID / RESET (params)
// ===============================
export const statusSettingIdParamSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Status setting id is required"),
  }),
});

// ===============================
// UPDATE
// ===============================
export const updateStatusSettingSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Status setting id is required"),
  }),
  body: z
    .object({
      label: z
        .string({ error: "Label must be a string" })
        .trim()
        .min(2, "Label must be at least 2 characters")
        .max(60, "Label must be at most 60 characters")
        .optional(),
      publicLabel: z.string().trim().max(60).optional(),
      description: z.string().trim().max(255).optional(),
      color: hexColor,
      sortOrder: z
        .number({ error: "Sort order must be a number" })
        .int("Sort order must be a whole number")
        .min(0, "Sort order cannot be negative")
        .max(999, "Sort order must be at most 999")
        .optional(),
      isPublicVisible: booleanField("isPublicVisible").optional(),
      isActive: booleanField("isActive").optional(),
      notifyCustomer: booleanField("notifyCustomer").optional(),
    })
    .refine((body) => Object.keys(body).length > 0, {
      error: "At least one field is required to update",
    }),
});

export type TUpdateStatusSettingPayload = z.infer<
  typeof updateStatusSettingSchema
>["body"];
