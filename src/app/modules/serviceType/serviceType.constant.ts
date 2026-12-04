// Query params accepted by GET /service-types (besides pagination options)
export const SERVICE_TYPE_FILTERABLE_FIELDS = [
  "searchTerm",
  "cargoMode",
  "pricingType",
  "isActive",
] as const;

export const SERVICE_TYPE_SEARCHABLE_FIELDS = [
  "code",
  "name",
  "description",
] as const;

export const SERVICE_TYPE_SORTABLE_FIELDS = [
  "createdAt",
  "updatedAt",
  "name",
  "code",
  "cargoMode",
  "pricingType",
  "baseCharge",
  "perKgRate",
  "estimatedDays",
];

export const SERVICE_TYPE_UPDATABLE_FIELDS = [
  "code",
  "name",
  "description",
  "cargoMode",
  "pricingType",
  "baseCharge",
  "perKgRate",
  "minCharge",
  "handlingFee",
  "insuranceRatePercent",
  "estimatedDays",
  "isActive",
] as const;

// Optional text columns: empty string is stored as null
export const SERVICE_TYPE_NULLABLE_FIELDS: readonly string[] = ["description"];

export const ServiceTypeMessages = {
  CREATED: "Service type created successfully",
  RETRIEVED_ALL: "Service types retrieved successfully",
  RETRIEVED: "Service type retrieved successfully",
  UPDATED: "Service type updated successfully",
  DELETED: "Service type deleted successfully",
  CALCULATED: "Charge calculated successfully",
  NOT_FOUND: "Service type not found",
  CODE_EXISTS: "Service type code already exists",
  INACTIVE: "This service type is inactive",
  FLAT_NEEDS_BASE: "A flat-rate service needs a base charge greater than 0",
  WEIGHT_NEEDS_RATE:
    "A weight-based service needs a per-kg rate greater than 0",
  IN_USE:
    "This service type is already used by shipments and cannot be deleted. Deactivate it instead.",
} as const;
