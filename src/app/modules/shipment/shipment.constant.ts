import { CargoMode, ShipmentStatus } from "@prisma/client";

// Query params accepted by GET /shipments (besides pagination options)
export const SHIPMENT_FILTERABLE_FIELDS = [
  "searchTerm",
  "status",
  "recordStatus",
  "senderId",
  "receiverId",
  "originBranchId",
  "destinationBranchId",
  "currentBranchId",
  "serviceTypeId",
  "cargoMode",
  "from",
  "to",
  "overdue",
] as const;

export const SHIPMENT_SORTABLE_FIELDS = [
  "createdAt",
  "updatedAt",
  "bookingDate",
  "expectedDeliveryDate",
  "trackingNumber",
  "status",
  "recordStatus",
  "totalWeight",
  "packageCount",
];

// Normal flow, in order. The index is used to stop shipments moving backwards.
export const FLOW_STATUSES: ShipmentStatus[] = [
  ShipmentStatus.BOOKED,
  ShipmentStatus.RECEIVED,
  ShipmentStatus.PROCESSING,
  ShipmentStatus.DISPATCHED,
  ShipmentStatus.IN_TRANSIT,
  ShipmentStatus.ARRIVED_AT_DESTINATION,
  ShipmentStatus.OUT_FOR_DELIVERY,
  ShipmentStatus.DELIVERED,
];

export const EXCEPTION_STATUSES: ShipmentStatus[] = [
  ShipmentStatus.ON_HOLD,
  ShipmentStatus.DELAYED,
  ShipmentStatus.FAILED_DELIVERY,
  ShipmentStatus.DAMAGED,
  ShipmentStatus.LOST,
  ShipmentStatus.RETURNED,
  ShipmentStatus.CANCELLED,
];

// No further status updates once a shipment reaches one of these
export const TERMINAL_STATUSES: ShipmentStatus[] = [
  ShipmentStatus.DELIVERED,
  ShipmentStatus.CANCELLED,
  ShipmentStatus.RETURNED,
  ShipmentStatus.LOST,
];

// While DRAFT / BOOKED (and not yet moving) everything below can be edited
export const SHIPMENT_FULL_EDIT_FIELDS = [
  "senderId",
  "receiverId",
  "originBranchId",
  "destinationBranchId",
  "originCountry",
  "originCity",
  "destinationCountry",
  "destinationCity",
  "pickupAddress",
  "deliveryAddress",
  "serviceTypeId",
  "cargoMode",
  "bookingDate",
  "expectedDeliveryDate",
  "cargoDescription",
  "packageCount",
  "totalWeight",
  "length",
  "width",
  "height",
  "declaredValue",
  "currency",
  "handlingInstructions",
  "internalNotes",
  "manualReference",
] as const;

// Once confirmed or in progress only these can still change
export const SHIPMENT_LIMITED_EDIT_FIELDS: readonly string[] = [
  "deliveryAddress",
  "expectedDeliveryDate",
  "handlingInstructions",
  "internalNotes",
];

// Optional text / id columns: empty string or null is stored as null
export const SHIPMENT_NULLABLE_FIELDS: readonly string[] = [
  "originBranchId",
  "destinationBranchId",
  "originCountry",
  "destinationCountry",
  "pickupAddress",
  "handlingInstructions",
  "internalNotes",
  "manualReference",
];

export const SHIPMENT_DATE_FIELDS: readonly string[] = [
  "bookingDate",
  "expectedDeliveryDate",
];

export const SHIPMENT_SEQUENCE_KEY = "shipment-tracking";

export const DEFAULT_CARGO_MODE = CargoMode.ROAD;

export const ShipmentMessages = {
  CREATED: "Shipment created successfully",
  RETRIEVED_ALL: "Shipments retrieved successfully",
  RETRIEVED: "Shipment retrieved successfully",
  LOOKUP: "Shipment found",
  UPDATED: "Shipment updated successfully",
  BOOKED: "Shipment booked successfully",
  CONFIRMED: "Shipment confirmed successfully",
  CANCELLED: "Shipment cancelled successfully",
  STATUS_UPDATED: "Shipment status updated successfully",
  DELETED: "Shipment deleted successfully",
  NOT_FOUND: "Shipment not found",
  SENDER_NOT_FOUND: "Sender customer not found",
  RECEIVER_NOT_FOUND: "Receiver customer not found",
  CUSTOMER_INACTIVE: "This customer is inactive",
  BRANCH_NOT_FOUND: "Branch not found",
  BRANCH_INACTIVE: "This branch is inactive",
  SERVICE_NOT_FOUND: "Service type not found",
  SERVICE_INACTIVE: "This service type is inactive",
  MANUAL_REF_FORBIDDEN: "Only the owner or an admin can set a manual reference",
  MANUAL_REF_EXISTS: "This manual reference is already used by another shipment",
  ORIGIN_MISSING:
    "Origin city is required (or choose an origin branch / a sender with a city)",
  DESTINATION_MISSING:
    "Destination city is required (or choose a destination branch / a receiver with a city)",
  ADDRESS_MISSING:
    "Delivery address is required (or choose a receiver that has an address)",
  PACKAGES_CALCULATED:
    "Package count and weight are calculated from the packages. Edit the packages instead.",
  NOT_EDITABLE: "This shipment can no longer be edited",
  EDIT_LOCKED:
    "These fields cannot be changed once the shipment is confirmed or in progress",
  ONLY_DRAFT_BOOK: "Only a draft shipment can be booked",
  ONLY_BOOKED_CONFIRM: "Only a booked shipment can be confirmed",
  ALREADY_CANCELLED: "This shipment is already cancelled",
  CANNOT_CANCEL: "A delivered, returned or lost shipment cannot be cancelled",
  BOOK_FIRST: "Book the shipment before updating its status",
  STATUS_CANCEL_ACTION: "Use the cancel action to cancel a shipment",
  STATUS_BOOKED_ACTION: "Use the book action to book a draft shipment",
  TERMINAL: "This shipment is already finished and its status cannot change",
  FUTURE_EVENT: "Event time cannot be in the future",
  ONLY_DRAFT_DELETE:
    "Only a draft shipment can be deleted. Cancel the shipment instead.",
  IN_USE:
    "This shipment already has deliveries, invoices or payments and cannot be deleted. Cancel it instead.",
} as const;
