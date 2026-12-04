import { DeliveryStatus, ShipmentStatus } from "@prisma/client";

// Query params accepted by GET /deliveries (besides pagination options)
export const DELIVERY_FILTERABLE_FIELDS = [
  "searchTerm",
  "shipmentId",
  "status",
  "assignedToId",
  "from",
  "to",
] as const;

export const DELIVERY_SORTABLE_FIELDS = [
  "createdAt",
  "plannedDate",
  "completedAt",
  "deliveryNumber",
  "status",
];

export const DELIVERY_UPDATABLE_FIELDS = [
  "assignedToId",
  "partnerName",
  "vehicle",
  "plannedDate",
  "notes",
] as const;

// Optional columns: empty string / null is stored as null
export const DELIVERY_NULLABLE_FIELDS: readonly string[] = [
  "assignedToId",
  "partnerName",
  "vehicle",
  "plannedDate",
  "notes",
];

// A delivery that is not finished: only one of these can exist per shipment.
// FAILED stays open because the same delivery is tried again.
export const OPEN_DELIVERY_STATUSES: DeliveryStatus[] = [
  DeliveryStatus.ASSIGNED,
  DeliveryStatus.OUT_FOR_DELIVERY,
  DeliveryStatus.FAILED,
];

// A delivery can be assigned once the shipment has been received
export const DELIVERY_ALLOWED_SHIPMENT_STATUSES: ShipmentStatus[] = [
  ShipmentStatus.RECEIVED,
  ShipmentStatus.PROCESSING,
  ShipmentStatus.DISPATCHED,
  ShipmentStatus.IN_TRANSIT,
  ShipmentStatus.ARRIVED_AT_DESTINATION,
  ShipmentStatus.OUT_FOR_DELIVERY,
  ShipmentStatus.FAILED_DELIVERY,
  ShipmentStatus.DELAYED,
  ShipmentStatus.DAMAGED,
];

export const DELIVERY_SEQUENCE_KEY = "delivery-number";

export const DeliveryMessages = {
  CREATED: "Delivery assigned successfully",
  RETRIEVED_ALL: "Deliveries retrieved successfully",
  RETRIEVED: "Delivery retrieved successfully",
  SUMMARY: "Delivery summary retrieved successfully",
  DRIVERS: "Delivery staff retrieved successfully",
  UPDATED: "Delivery updated successfully",
  STARTED: "Delivery is now out for delivery",
  ATTEMPT_RECORDED: "Delivery attempt recorded successfully",
  CANCELLED: "Delivery cancelled successfully",
  DELETED: "Delivery deleted successfully",
  NOT_FOUND: "Delivery not found",
  SHIPMENT_NOT_FOUND: "Shipment not found",
  NOT_BOOKED: "Only a booked or confirmed shipment can be delivered",
  SHIPMENT_STATUS_BLOCKED:
    "The shipment must be received first, and cannot be finished, cancelled or on hold",
  ALREADY_OPEN: "This shipment already has a delivery in progress. Finish or cancel it first",
  ASSIGNEE_REQUIRED: "Assign a delivery staff member or enter a delivery partner",
  ASSIGNEE_NOT_FOUND: "Delivery staff member not found",
  ASSIGNEE_INVALID: "The selected user is not an active delivery staff member",
  ONLY_ASSIGNED_START: "Only an assigned or failed delivery can be started",
  ONLY_OUT_ATTEMPT: "Start the delivery before recording an attempt",
  ONLY_EDITABLE: "Only an assigned or failed delivery can be edited",
  ONLY_OPEN_CANCEL: "Only a delivery that is not finished can be cancelled",
  ONLY_DELETABLE: "Only a delivery without attempts that is assigned or cancelled can be deleted",
  FUTURE_TIME: "Time cannot be in the future",
} as const;
