import { NotificationChannel, NotificationEvent, NotificationStatus } from "@prisma/client";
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

export const eventSchema = z.enum(NotificationEvent, {
  error: "event must be BOOKED, DISPATCHED, ARRIVED, OUT_FOR_DELIVERY, DELIVERED or EXCEPTION",
});

export const channelSchema = z.enum(NotificationChannel, {
  error: "channel must be EMAIL, SMS or WHATSAPP",
});

const statusSchema = z.enum(NotificationStatus, {
  error: "status must be PENDING, SENT or FAILED",
});

// ===============================
// GET ALL (query)
// ===============================
export const getAllNotificationsSchema = z.object({
  query: z.object({
    searchTerm: z.string().optional(),
    shipmentId: z.string().optional(),
    customerId: z.string().optional(),
    event: eventSchema.optional(),
    channel: channelSchema.optional(),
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
// GET BY ID / RETRY (params)
// ===============================
export const notificationIdParamSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Notification id is required"),
  }),
});

// ===============================
// SEND (manual notification for a shipment)
// ===============================
export const sendNotificationSchema = z.object({
  body: z.object({
    shipmentId: stringField("Shipment").trim().min(1, "Shipment is required"),
    event: eventSchema,
    // empty = every channel that has an active template for the event
    channels: z.array(channelSchema).min(1, "Select at least one channel").optional(),
    // empty = the people that normally get this event
    recipients: z
      .array(z.enum(["SENDER", "RECEIVER"], { error: "recipients can be SENDER or RECEIVER" }))
      .min(1, "Select at least one recipient")
      .optional(),
  }),
});

export type TSendNotificationPayload = z.infer<typeof sendNotificationSchema>["body"];
