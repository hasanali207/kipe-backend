// Query params accepted by GET /customers (besides pagination options)
export const CUSTOMER_FILTERABLE_FIELDS = [
  "searchTerm",
  "country",
  "city",
  "isFrequent",
  "isActive",
] as const;

export const CUSTOMER_SEARCHABLE_FIELDS = [
  "name",
  "companyName",
  "phone",
  "whatsapp",
  "email",
  "customerNumber",
  "city",
] as const;

export const CUSTOMER_SORTABLE_FIELDS = [
  "createdAt",
  "updatedAt",
  "name",
  "customerNumber",
  "city",
  "country",
];

// customerNumber and userId (portal login) are never updated from here
export const CUSTOMER_UPDATABLE_FIELDS = [
  "name",
  "companyName",
  "phone",
  "whatsapp",
  "email",
  "country",
  "city",
  "address",
  "notes",
  "isFrequent",
  "isActive",
] as const;

// Optional text columns: empty string is stored as null
export const CUSTOMER_NULLABLE_FIELDS: readonly string[] = [
  "companyName",
  "whatsapp",
  "email",
  "country",
  "city",
  "address",
  "notes",
];

// Key of the shared Sequence row used for customer numbers
export const CUSTOMER_SEQUENCE_KEY = "customer-number";

export const CustomerMessages = {
  CREATED: "Customer created successfully",
  RETRIEVED_ALL: "Customers retrieved successfully",
  RETRIEVED: "Customer retrieved successfully",
  SHIPMENTS_RETRIEVED: "Customer shipment history retrieved successfully",
  UPDATED: "Customer updated successfully",
  DELETED: "Customer deleted successfully",
  NOT_FOUND: "Customer not found",
  IN_USE:
    "This customer already has shipments, invoices or a portal account and cannot be deleted. Deactivate the customer instead.",
} as const;
