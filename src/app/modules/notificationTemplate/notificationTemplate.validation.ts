import { z } from "zod";
import { channelSchema, eventSchema } from "../notification/notification.validation";

// zod v4: use `error` (function or string) instead of required_error / errorMap
const stringField = (label: string) =>
  z.string({
    error: (issue) =>
      issue.input === undefined
        ? `${label} is required`
        : `${label} must be a string`,
  });

const body = stringField("Message body")
  .trim()
  .min(5, "Message body must be at least 5 characters")
  .max(5000, "Message body is too long");

const subject = z.string().trim().max(150, "Subject must be at most 150 characters");

// ===============================
// CREATE
// ===============================
export const createTemplateSchema = z.object({
  body: z.object({
    event: eventSchema,
    channel: channelSchema,
    // required for EMAIL, ignored for SMS / WHATSAPP
    subject: subject.optional(),
    body,
    isActive: z.boolean({ error: "isActive must be true or false" }).optional(),
  }),
});

// ===============================
// GET ALL (query)
// ===============================
export const getAllTemplatesSchema = z.object({
  query: z.object({
    searchTerm: z.string().optional(),
    event: eventSchema.optional(),
    channel: channelSchema.optional(),
    isActive: z
      .enum(["true", "false"], { error: "isActive must be true or false" })
      .optional(),
  }),
});

// ===============================
// GET BY ID / DELETE (params)
// ===============================
export const templateIdParamSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Template id is required"),
  }),
});

// ===============================
// UPDATE
// ===============================
export const updateTemplateSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Template id is required"),
  }),
  body: z
    .object({
      subject: subject.optional(),
      body: body.optional(),
      isActive: z.boolean({ error: "isActive must be true or false" }).optional(),
    })
    .refine((value) => Object.keys(value).length > 0, {
      error: "At least one field is required to update",
    }),
});

// ===============================
// PREVIEW (with a real shipment, or with sample data)
// ===============================
export const previewTemplateSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Template id is required"),
  }),
  body: z.object({
    shipmentId: z.string().trim().min(1).optional(),
  }),
});

// ===============================
// TEST (sends a real message to one address / number)
// ===============================
export const testTemplateSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Template id is required"),
  }),
  body: z.object({
    recipient: stringField("Recipient").trim().min(5, "Enter an email address or phone number").max(120),
  }),
});

export type TCreateTemplatePayload = z.infer<typeof createTemplateSchema>["body"];
export type TUpdateTemplatePayload = z.infer<typeof updateTemplateSchema>["body"];
export type TPreviewTemplatePayload = z.infer<typeof previewTemplateSchema>["body"];
export type TTestTemplatePayload = z.infer<typeof testTemplateSchema>["body"];
