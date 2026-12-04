import { ChargeType, InvoiceStatus } from "@prisma/client";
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

// Money columns are Decimal(14,2): send numbers, not strings
const money = (label: string) =>
  z
    .number({ error: `${label} must be a number` })
    .min(0, `${label} cannot be negative`)
    .max(999999999999.99, `${label} is too large`);

const invoiceStatusSchema = z.enum(InvoiceStatus, {
  error: "status must be DRAFT, ISSUED, PARTIALLY_PAID, PAID or CANCELLED",
});

const itemSchema = z.object({
  type: z.enum(ChargeType, {
    error: "type must be FREIGHT, HANDLING, PACKAGING, INSURANCE or OTHER",
  }),
  description: stringField("Item description")
    .trim()
    .min(2, "Item description must be at least 2 characters")
    .max(255, "Item description must be at most 255 characters"),
  quantity: z
    .number({ error: "Quantity must be a number" })
    .int("Quantity must be a whole number")
    .min(1, "Quantity must be at least 1")
    .max(100000, "Quantity is too large"),
  unitPrice: money("Unit price"),
});

const items = z.array(itemSchema).min(1, "Add at least one item").max(100, "At most 100 items");

// ===============================
// CREATE (from the shipment's charges, or from the items sent)
// ===============================
export const createInvoiceSchema = z.object({
  body: z.object({
    shipmentId: stringField("Shipment").trim().min(1, "Shipment is required"),
    // sender or receiver of the shipment (empty = the sender)
    customerId: z.string().trim().min(1).optional(),
    items: items.optional(),
    discount: money("Discount").optional(),
    tax: money("Tax").optional(),
    dueDate: dateString("Due date").optional(),
    notes: z.string().trim().max(500).optional(),
    // true = issue right away, otherwise it is saved as a DRAFT
    issue: z.boolean({ error: "issue must be true or false" }).optional(),
  }),
});

// ===============================
// GET ALL (query)
// ===============================
export const getAllInvoicesSchema = z.object({
  query: z.object({
    searchTerm: z.string().optional(),
    status: invoiceStatusSchema.optional(),
    customerId: z.string().optional(),
    shipmentId: z.string().optional(),
    from: dateString("from").optional(),
    to: dateString("to").optional(),
    overdue: z
      .enum(["true", "false"], { error: "overdue must be true or false" })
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
// GET BY ID / ISSUE / DELETE (params)
// ===============================
export const invoiceIdParamSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Invoice id is required"),
  }),
});

// ===============================
// UPDATE (draft only). Sending `items` replaces all items.
// ===============================
export const updateInvoiceSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Invoice id is required"),
  }),
  body: z
    .object({
      items: items.optional(),
      discount: money("Discount").optional(),
      tax: money("Tax").optional(),
      // null clears the due date
      dueDate: dateString("Due date").nullable().optional(),
      notes: z.string().trim().max(500).optional(),
    })
    .refine((body) => Object.keys(body).length > 0, {
      error: "At least one field is required to update",
    }),
});

// ===============================
// CANCEL
// ===============================
export const cancelInvoiceSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Invoice id is required"),
  }),
  body: z.object({
    reason: stringField("Reason")
      .trim()
      .min(3, "Reason must be at least 3 characters")
      .max(255, "Reason must be at most 255 characters"),
  }),
});

export type TCreateInvoicePayload = z.infer<typeof createInvoiceSchema>["body"];
export type TUpdateInvoicePayload = z.infer<typeof updateInvoiceSchema>["body"];
export type TCancelInvoicePayload = z.infer<typeof cancelInvoiceSchema>["body"];
