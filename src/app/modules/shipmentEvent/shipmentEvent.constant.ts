// Query params accepted by GET /shipment-events (besides pagination options)
export const SHIPMENT_EVENT_FILTERABLE_FIELDS = [
  "searchTerm",
  "shipmentId",
  "status",
  "branchId",
  "isPublic",
  "from",
  "to",
] as const;

export const SHIPMENT_EVENT_SORTABLE_FIELDS = ["eventTime", "createdAt", "status"];

// Status, shipment and time of an event never change (it is the audit trail).
// Only the wording and the visibility can be corrected.
export const SHIPMENT_EVENT_UPDATABLE_FIELDS = [
  "notes",
  "publicNote",
  "location",
  "isPublic",
] as const;

// Optional text columns: empty string is stored as null
export const SHIPMENT_EVENT_NULLABLE_FIELDS: readonly string[] = [
  "notes",
  "publicNote",
  "location",
];

// Branch staff can correct their own event for this long (typo window)
export const EVENT_EDIT_WINDOW_MINUTES = 60;

// Most codes in one bulk scan
export const MAX_BULK_CODES = 100;

export const ShipmentEventMessages = {
  CREATED: "Tracking note added successfully",
  RETRIEVED_ALL: "Tracking events retrieved successfully",
  RETRIEVED: "Tracking event retrieved successfully",
  UPDATED: "Tracking event updated successfully",
  SCANNED: "Scan recorded successfully",
  BULK_SCANNED: "Bulk scan finished",
  NOT_FOUND: "Tracking event not found",
  SHIPMENT_NOT_FOUND: "Shipment not found",
  BRANCH_NOT_FOUND: "Branch not found",
  BRANCH_INACTIVE: "This branch is inactive",
  DRAFT_SHIPMENT: "A draft shipment has no tracking history. Book it first",
  EMPTY_NOTE: "Add a note, a public note or a location",
  FUTURE_EVENT: "Event time cannot be in the future",
  EDIT_FORBIDDEN: `You can only change your own events, within ${EVENT_EDIT_WINDOW_MINUTES} minutes of creating them`,
  DUPLICATE_SHIPMENT: "Same shipment as an earlier code in this scan",
} as const;
