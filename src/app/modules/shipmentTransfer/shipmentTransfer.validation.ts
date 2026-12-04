import { TransferStatus } from "@prisma/client";
import { z } from "zod";

// zod v4: use `error` (function or string) instead of required_error / errorMap
const stringField = (label: string) =>
  z.string({
    error: (issue) =>
      issue.input === undefined
        ? `${label} is required`
        : `${label} must be a string`,
  });

const optionalText = (max = 255) => z.string().trim().max(max).optional();

const dateString = (label: string) =>
  z
    .string({ error: `${label} must be a date` })
    .refine((value) => !Number.isNaN(Date.parse(value)), {
      error: `${label} must be a valid date`,
    });

const transferStatusSchema = z.enum(TransferStatus, {
  error: "status must be DISPATCHED, RECEIVED or CANCELLED",
});

// ===============================
// CREATE (dispatch)
// ===============================
export const createTransferSchema = z.object({
  body: z.object({
    shipmentId: stringField("Shipment").trim().min(1, "Shipment is required"),
    // empty = the branch that currently holds the shipment
    fromBranchId: z.string().trim().min(1).optional(),
    toBranchId: stringField("Destination branch").trim().min(1, "Destination branch is required"),
    // vehicle / flight / vessel / manifest number
    reference: optionalText(100),
    notes: optionalText(500),
    dispatchedAt: dateString("Dispatch time").optional(),
  }),
});

// ===============================
// GET ALL (query)
// ===============================
export const getAllTransfersSchema = z.object({
  query: z.object({
    searchTerm: z.string().optional(),
    shipmentId: z.string().optional(),
    fromBranchId: z.string().optional(),
    toBranchId: z.string().optional(),
    status: transferStatusSchema.optional(),
    // for branch staff: incoming = coming to my branch, outgoing = leaving my branch
    direction: z
      .enum(["incoming", "outgoing"], { error: "direction must be incoming or outgoing" })
      .optional(),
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
// GET BY ID / DELETE (params)
// ===============================
export const transferIdParamSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Transfer id is required"),
  }),
});

// ===============================
// UPDATE (reference and notes while on the way)
// ===============================
export const updateTransferSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Transfer id is required"),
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
// RECEIVE
// ===============================
export const receiveTransferSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Transfer id is required"),
  }),
  body: z.object({
    notes: optionalText(500),
    receivedAt: dateString("Received time").optional(),
  }),
});

// ===============================
// CANCEL
// ===============================
export const cancelTransferSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Transfer id is required"),
  }),
  body: z.object({
    reason: stringField("Reason")
      .trim()
      .min(3, "Reason must be at least 3 characters")
      .max(255, "Reason must be at most 255 characters"),
  }),
});

export type TCreateTransferPayload = z.infer<typeof createTransferSchema>["body"];
export type TUpdateTransferPayload = z.infer<typeof updateTransferSchema>["body"];
export type TReceiveTransferPayload = z.infer<typeof receiveTransferSchema>["body"];
export type TCancelTransferPayload = z.infer<typeof cancelTransferSchema>["body"];
