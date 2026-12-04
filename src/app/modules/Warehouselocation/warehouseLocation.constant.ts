// Query params accepted by GET /warehouse-locations (besides pagination options)
export const WAREHOUSE_LOCATION_FILTERABLE_FIELDS = [
  "searchTerm",
  "branchId",
  "isActive",
] as const;

export const WAREHOUSE_LOCATION_SORTABLE_FIELDS = [
  "createdAt",
  "updatedAt",
  "code",
];

// branchId is not updatable: packages are tied to the branch through the location
export const WAREHOUSE_LOCATION_UPDATABLE_FIELDS = [
  "code",
  "description",
  "isActive",
] as const;

// Optional text columns: empty string is stored as null
export const WAREHOUSE_LOCATION_NULLABLE_FIELDS: readonly string[] = [
  "description",
];

export const WarehouseLocationMessages = {
  CREATED: "Warehouse location created successfully",
  RETRIEVED_ALL: "Warehouse locations retrieved successfully",
  RETRIEVED: "Warehouse location retrieved successfully",
  UPDATED: "Warehouse location updated successfully",
  DELETED: "Warehouse location deleted successfully",
  NOT_FOUND: "Warehouse location not found",
  BRANCH_NOT_FOUND: "Branch not found",
  BRANCH_INACTIVE: "Cannot add a location to an inactive branch",
  CODE_EXISTS: "This location code already exists in the selected branch",
  IN_USE:
    "This location still holds packages and cannot be deleted. Move the packages or deactivate the location instead.",
} as const;
