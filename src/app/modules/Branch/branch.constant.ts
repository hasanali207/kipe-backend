// Query params accepted by GET /branches (besides pagination options)
export const BRANCH_FILTERABLE_FIELDS = [
  "searchTerm",
  "type",
  "country",
  "city",
  "isActive",
] as const;

export const BRANCH_SEARCHABLE_FIELDS = [
  "name",
  "code",
  "city",
  "country",
  "phone",
  "email",
  "contactPerson",
] as const;

export const BRANCH_SORTABLE_FIELDS = [
  "createdAt",
  "updatedAt",
  "name",
  "code",
  "city",
  "country",
  "type",
];

export const BRANCH_UPDATABLE_FIELDS = [
  "code",
  "name",
  "type",
  "country",
  "city",
  "address",
  "phone",
  "email",
  "contactPerson",
  "isActive",
] as const;

// Optional text columns: empty string is stored as null
export const BRANCH_NULLABLE_FIELDS: readonly string[] = [
  "address",
  "phone",
  "email",
  "contactPerson",
];

export const BranchMessages = {
  CREATED: "Branch created successfully",
  RETRIEVED_ALL: "Branches retrieved successfully",
  RETRIEVED: "Branch retrieved successfully",
  UPDATED: "Branch updated successfully",
  DELETED: "Branch deleted successfully",
  NOT_FOUND: "Branch not found",
  CODE_EXISTS: "Branch code already exists",
  IN_USE:
    "This branch is already used by staff, shipments, transfers or locations and cannot be deleted. Deactivate it instead.",
} as const;
