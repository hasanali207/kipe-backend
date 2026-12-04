// Query params accepted by GET /payments (besides pagination options)
export const PAYMENT_FILTERABLE_FIELDS = [
  "searchTerm",
  "invoiceId",
  "shipmentId",
  "method",
  "status",
  "from",
  "to",
] as const;

export const PAYMENT_SORTABLE_FIELDS = [
  "paymentDate",
  "createdAt",
  "amount",
  "paymentNumber",
  "status",
];

// The amount, invoice and method of a payment never change (financial record).
// Only the wording can be corrected.
export const PAYMENT_UPDATABLE_FIELDS = ["reference", "notes"] as const;

// Optional text columns: empty string is stored as null
export const PAYMENT_NULLABLE_FIELDS: readonly string[] = ["reference", "notes"];

export const PAYMENT_SEQUENCE_KEY = "payment-number";

export const PaymentMessages = {
  CREATED: "Payment recorded successfully",
  RETRIEVED_ALL: "Payments retrieved successfully",
  RETRIEVED: "Payment retrieved successfully",
  UPDATED: "Payment updated successfully",
  REVERSED: "Payment reversed successfully",
  NOT_FOUND: "Payment not found",
  INVOICE_NOT_FOUND: "Invoice not found",
  INVOICE_NOT_PAYABLE: "Payments can only be recorded on an issued or partially paid invoice",
  OVERPAY: "The amount is more than the balance of the invoice",
  FUTURE_DATE: "Payment date cannot be in the future",
  ONLY_COMPLETED_REVERSE: "Only a completed payment can be reversed",
} as const;
