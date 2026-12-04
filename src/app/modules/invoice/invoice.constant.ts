import { InvoiceStatus } from "@prisma/client";

// Query params accepted by GET /invoices (besides pagination options)
export const INVOICE_FILTERABLE_FIELDS = [
  "searchTerm",
  "status",
  "customerId",
  "shipmentId",
  "from",
  "to",
  "overdue",
] as const;

export const INVOICE_SORTABLE_FIELDS = [
  "createdAt",
  "issueDate",
  "dueDate",
  "invoiceNumber",
  "total",
  "paidAmount",
  "status",
];

// Optional text columns: empty string is stored as null
export const INVOICE_NULLABLE_FIELDS: readonly string[] = ["notes"];

// An invoice that still expects money
export const UNPAID_INVOICE_STATUSES: InvoiceStatus[] = [
  InvoiceStatus.ISSUED,
  InvoiceStatus.PARTIALLY_PAID,
];

export const INVOICE_SEQUENCE_KEY = "invoice-number";

export const InvoiceMessages = {
  CREATED: "Invoice created successfully",
  RETRIEVED_ALL: "Invoices retrieved successfully",
  RETRIEVED: "Invoice retrieved successfully",
  UPDATED: "Invoice updated successfully",
  ISSUED: "Invoice issued successfully",
  CANCELLED: "Invoice cancelled successfully",
  DELETED: "Invoice deleted successfully",
  NOT_FOUND: "Invoice not found",
  SHIPMENT_NOT_FOUND: "Shipment not found",
  SHIPMENT_CANCELLED: "The shipment is cancelled and cannot be invoiced",
  CUSTOMER_NOT_FOUND: "Customer not found",
  CUSTOMER_NOT_PARTY: "The invoice can only be addressed to the sender or the receiver of the shipment",
  ALREADY_INVOICED:
    "This shipment already has an invoice. Cancel it first to create a new one",
  NO_ITEMS:
    "There is nothing to invoice. Add charges to the shipment (or apply the service pricing), or send items",
  DISCOUNT_TOO_HIGH: "The discount cannot be more than the subtotal",
  ONLY_DRAFT_EDIT: "Only a draft invoice can be edited",
  ONLY_DRAFT_ISSUE: "Only a draft invoice can be issued",
  ONLY_OPEN_CANCEL: "Only a draft or an issued invoice that has no payments can be cancelled",
  HAS_PAYMENTS: "This invoice has payments. Reverse them before cancelling the invoice",
  ONLY_DRAFT_DELETE: "Only a draft invoice without payments can be deleted. Cancel it instead",
  TOTAL_BELOW_PAID: "The new total cannot be lower than the amount already paid",
} as const;
