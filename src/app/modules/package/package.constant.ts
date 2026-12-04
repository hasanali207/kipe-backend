import { ShipmentStatus } from "@prisma/client";

// Query params accepted by GET /packages (besides pagination options)
export const PACKAGE_FILTERABLE_FIELDS = [
  "searchTerm",
  "shipmentId",
  "status",
  "locationId",
  "branchId",
] as const;

export const PACKAGE_SORTABLE_FIELDS = [
  "createdAt",
  "updatedAt",
  "packageNumber",
  "weight",
  "quantity",
  "status",
];

// packageNumber (barcode) and shipmentId never change
export const PACKAGE_UPDATABLE_FIELDS = [
  "packageType",
  "quantity",
  "weight",
  "length",
  "width",
  "height",
  "contentsDescription",
] as const;

// Optional columns: empty string / null is stored as null
export const PACKAGE_NULLABLE_FIELDS: readonly string[] = [
  "packageType",
  "length",
  "width",
  "height",
  "contentsDescription",
];

// Packages can be added, changed or removed only before the shipment is dispatched
export const PACKAGE_EDITABLE_SHIPMENT_STATUSES: ShipmentStatus[] = [
  ShipmentStatus.BOOKED,
  ShipmentStatus.RECEIVED,
  ShipmentStatus.PROCESSING,
];

// Most identical packages that can be created in one request
export const MAX_PACKAGE_COPIES = 50;

export const PackageMessages = {
  CREATED: "Package created successfully",
  RETRIEVED_ALL: "Packages retrieved successfully",
  RETRIEVED: "Package retrieved successfully",
  LOOKUP: "Package found",
  UPDATED: "Package updated successfully",
  MOVED: "Package location updated successfully",
  EXCEPTION_RECORDED: "Package status recorded successfully",
  DELETED: "Package deleted successfully",
  NOT_FOUND: "Package not found",
  SHIPMENT_NOT_FOUND: "Shipment not found",
  LOCKED:
    "Packages can only be added, changed or removed while the shipment is booked, received or processing",
  LOCATION_NOT_FOUND: "Warehouse location not found",
  LOCATION_INACTIVE: "This warehouse location is inactive",
  LOCATION_OTHER_BRANCH:
    "This location belongs to a different branch than the one holding the shipment",
  SHIPMENT_FINISHED: "The shipment is finished or cancelled, so the package cannot be moved",
  SHIPMENT_CANCELLED: "The shipment is cancelled",
  SAME_STATUS: "The package already has this status",
} as const;
