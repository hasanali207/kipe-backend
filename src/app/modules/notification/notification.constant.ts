import { NotificationEvent, ShipmentStatus } from "@prisma/client";

// Query params accepted by GET /notifications (besides pagination options)
export const NOTIFICATION_FILTERABLE_FIELDS = [
  "searchTerm",
  "shipmentId",
  "customerId",
  "event",
  "channel",
  "status",
  "from",
  "to",
] as const;

export const NOTIFICATION_SORTABLE_FIELDS = ["createdAt", "sentAt", "status", "event", "channel"];

// Which shipment status triggers which notification. Statuses that are not listed
// (received, processing, in transit, cancelled) never notify by themselves.
export const STATUS_TO_EVENT: Partial<Record<ShipmentStatus, NotificationEvent>> = {
  [ShipmentStatus.BOOKED]: NotificationEvent.BOOKED,
  [ShipmentStatus.DISPATCHED]: NotificationEvent.DISPATCHED,
  [ShipmentStatus.ARRIVED_AT_DESTINATION]: NotificationEvent.ARRIVED,
  [ShipmentStatus.OUT_FOR_DELIVERY]: NotificationEvent.OUT_FOR_DELIVERY,
  [ShipmentStatus.DELIVERED]: NotificationEvent.DELIVERED,
  [ShipmentStatus.ON_HOLD]: NotificationEvent.EXCEPTION,
  [ShipmentStatus.DELAYED]: NotificationEvent.EXCEPTION,
  [ShipmentStatus.FAILED_DELIVERY]: NotificationEvent.EXCEPTION,
  [ShipmentStatus.DAMAGED]: NotificationEvent.EXCEPTION,
  [ShipmentStatus.LOST]: NotificationEvent.EXCEPTION,
  [ShipmentStatus.RETURNED]: NotificationEvent.EXCEPTION,
};

export type Party = "SENDER" | "RECEIVER";

// Who receives each event
export const EVENT_RECIPIENTS: Record<NotificationEvent, Party[]> = {
  [NotificationEvent.BOOKED]: ["SENDER"],
  [NotificationEvent.DISPATCHED]: ["SENDER", "RECEIVER"],
  [NotificationEvent.ARRIVED]: ["RECEIVER"],
  [NotificationEvent.OUT_FOR_DELIVERY]: ["RECEIVER"],
  [NotificationEvent.DELIVERED]: ["SENDER", "RECEIVER"],
  [NotificationEvent.EXCEPTION]: ["SENDER"],
};

// The same message to the same person is not sent twice inside this window
export const DEDUPE_WINDOW_HOURS = 24;

export const NotificationMessages = {
  RETRIEVED_ALL: "Notifications retrieved successfully",
  RETRIEVED: "Notification retrieved successfully",
  SENT: "Notifications processed",
  RETRIED: "Notification retried",
  NOT_FOUND: "Notification not found",
  SHIPMENT_NOT_FOUND: "Shipment not found",
  SHIPMENT_DRAFT: "A draft shipment cannot be notified. Book it first",
  NO_TEMPLATE:
    "There is no active template for this event. Create or activate one in Notification Templates",
  NO_RECIPIENT: "None of the selected people has the contact detail the channels need",
  ONLY_FAILED_RETRY: "Only a failed notification can be retried",
} as const;
