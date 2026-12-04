import { PaymentMethod, PaymentStatus } from "@prisma/client";
import { z } from "zod";

// zod v4: use `error` (function or string) instead of required_error / errorMap
const stringField = (label: string) =>
  z.string({
    error: (issue) =>
      issue.input === undefined
        ? `${label} is required`
        : `${label} must be a string`,
  });

const dateString = (label: string) =>
  z
    .string({ error: `${label} must be a date` })
    .refine((value) => !Number.isNaN(Date.parse(value)), {
      error: `${label} must be a valid date`,
    });

const methodSchema = z.enum(PaymentMethod, {
  error: "method must be CASH, BANK_TRANSFER, MOBILE_MONEY, CARD, CHEQUE or ONLINE_GATEWAY",
});

const statusSchema = z.enum(PaymentStatus, {
  error: "status must be COMPLETED or REVERSED",
});

const optionalText = (max = 255) => z.string().trim().max(max).optional();

// ===============================
// CREATE (record a payment on an invoice)
// ===============================
export const createPaymentSchema = z.object({
  body: z.object({
    invoiceId: stringField("Invoice").trim().min(1, "Invoice is required"),
    method: methodSchema,
    // Decimal(14,2): send a number
    amount: z
      .number({ error: "Amount must be a number" })
      .min(0.01, "Amount must be greater than 0")
      .max(999999999999.99, "Amount is too large"),
    paymentDate: dateString("Payment date").optional(),
    // bank slip / mobile money transaction id / cheque number
    reference: optionalText(100),
    notes: optionalText(500),
    idempotencyKey: z.string().trim().min(8).max(100).optional(),
  }),
});

// ===============================
// GET ALL (query)
// ===============================
export const getAllPaymentsSchema = z.object({
  query: z.object({
    searchTerm: z.string().optional(),
    invoiceId: z.string().optional(),
    shipmentId: z.string().optional(),
    method: methodSchema.optional(),
    status: statusSchema.optional(),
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
export const paymentIdParamSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Payment id is required"),
  }),
});

// ===============================
// UPDATE (reference and notes only)
// ===============================
export const updatePaymentSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Payment id is required"),
  }),
  body: z
    .object({
      reference: optionalText(100),
      notes: optionalText(500),
    })
    .refine((body) => Object.keys(body).length > 0, {
      error: "At least one field is required to update",
    }),
});

// ===============================
// REVERSE (a payment recorded by mistake)
// ===============================
export const reversePaymentSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Payment id is required"),
  }),
  body: z.object({
    reason: stringField("Reason")
      .trim()
      .min(3, "Reason must be at least 3 characters")
      .max(255, "Reason must be at most 255 characters"),
  }),
});

export type TCreatePaymentPayload = z.infer<typeof createPaymentSchema>["body"];
export type TUpdatePaymentPayload = z.infer<typeof updatePaymentSchema>["body"];
export type TReversePaymentPayload = z.infer<typeof reversePaymentSchema>["body"];
