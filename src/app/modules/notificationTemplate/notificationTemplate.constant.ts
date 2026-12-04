import { NotificationChannel, NotificationEvent } from "@prisma/client";

// Query params accepted by GET /notification-templates
export const TEMPLATE_FILTERABLE_FIELDS = ["searchTerm", "event", "channel", "isActive"] as const;

export const TEMPLATE_SEARCHABLE_FIELDS = ["subject", "body"] as const;

// event and channel never change: delete the template and create another one
export const TEMPLATE_UPDATABLE_FIELDS = ["subject", "body", "isActive"] as const;

// Optional text columns: empty string is stored as null
export const TEMPLATE_NULLABLE_FIELDS: readonly string[] = ["subject"];

// Most characters in a message body (an SMS is cut by providers after a few segments)
export const MAX_BODY_LENGTH: Record<NotificationChannel, number> = {
  [NotificationChannel.EMAIL]: 5000,
  [NotificationChannel.SMS]: 600,
  [NotificationChannel.WHATSAPP]: 1500,
};

type DefaultTemplate = { event: NotificationEvent; subject: string; body: string };

// Created once, the first time the templates are opened (table empty).
// All start inactive: switch them on when a provider is configured.
export const DEFAULT_TEMPLATES: DefaultTemplate[] = [
  {
    event: NotificationEvent.BOOKED,
    subject: "Shipment {{trackingNumber}} booked",
    body: "Your shipment {{trackingNumber}} from {{originCity}} to {{destinationCity}} has been booked with {{companyName}}. Expected delivery: {{expectedDeliveryDate}}. Track it: {{trackingUrl}}",
  },
  {
    event: NotificationEvent.DISPATCHED,
    subject: "Shipment {{trackingNumber}} dispatched",
    body: "Shipment {{trackingNumber}} has been dispatched and is on its way to {{destinationCity}}. Track it: {{trackingUrl}}",
  },
  {
    event: NotificationEvent.ARRIVED,
    subject: "Shipment {{trackingNumber}} arrived",
    body: "Shipment {{trackingNumber}} has arrived in {{destinationCity}} and will be delivered soon. Track it: {{trackingUrl}}",
  },
  {
    event: NotificationEvent.OUT_FOR_DELIVERY,
    subject: "Shipment {{trackingNumber}} is out for delivery",
    body: "Shipment {{trackingNumber}} is out for delivery to {{receiverName}} today. Track it: {{trackingUrl}}",
  },
  {
    event: NotificationEvent.DELIVERED,
    subject: "Shipment {{trackingNumber}} delivered",
    body: "Shipment {{trackingNumber}} was delivered to {{receiverName}}. Thank you for choosing {{companyName}}.",
  },
  {
    event: NotificationEvent.EXCEPTION,
    subject: "Update on shipment {{trackingNumber}}",
    body: "There is an update on shipment {{trackingNumber}}: {{status}}. Please contact {{companyName}} for details. Track it: {{trackingUrl}}",
  },
];

export const TemplateMessages = {
  CREATED: "Template created successfully",
  RETRIEVED_ALL: "Templates retrieved successfully",
  RETRIEVED: "Template retrieved successfully",
  PLACEHOLDERS: "Placeholders retrieved successfully",
  UPDATED: "Template updated successfully",
  DELETED: "Template deleted successfully",
  PREVIEW: "Template preview generated",
  TEST_SENT: "Test message processed",
  NOT_FOUND: "Template not found",
  SHIPMENT_NOT_FOUND: "Shipment not found",
  EXISTS: "A template for this event and channel already exists. Edit it instead",
  SUBJECT_REQUIRED: "An email template needs a subject",
  BAD_PLACEHOLDERS: "Unknown placeholders",
  BODY_TOO_LONG: "The message is too long for this channel",
  BAD_EMAIL: "Enter a valid email address",
  BAD_PHONE: "Enter a valid phone number with the country code, e.g. +8801700000000",
} as const;
