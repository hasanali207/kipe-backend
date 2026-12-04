import { ChargeType, InvoiceStatus } from "@prisma/client";

// Query params accepted by GET /charges (besides pagination options)
export const CHARGE_FILTERABLE_FIELDS = ["searchTerm", "shipmentId", "type"] as const;

export const CHARGE_SORTABLE_FIELDS = ["createdAt", "amount", "type"];

export const CHARGE_UPDATABLE_FIELDS = ["type", "description", "amount"] as const;

// Optional text columns: empty string is stored as null
export const CHARGE_NULLABLE_FIELDS: readonly string[] = ["description"];

// Replaced when "apply service pricing" runs with replaceExisting
export const AUTO_PRICING_TYPES: ChargeType[] = [
  ChargeType.FREIGHT,
  ChargeType.HANDLING,
  ChargeType.INSURANCE,
];

// Once an invoice is issued the charges of that shipment are frozen
export const LOCKING_INVOICE_STATUSES: InvoiceStatus[] = [
  InvoiceStatus.ISSUED,
  InvoiceStatus.PARTIALLY_PAID,
  InvoiceStatus.PAID,
];

export const ChargeMessages = {
  CREATED: "Charge added successfully",
  RETRIEVED_ALL: "Charges retrieved successfully",
  RETRIEVED: "Charge retrieved successfully",
  UPDATED: "Charge updated successfully",
  DELETED: "Charge deleted successfully",
  PRICING_APPLIED: "Service pricing applied successfully",
  NOT_FOUND: "Charge not found",
  SHIPMENT_NOT_FOUND: "Shipment not found",
  SHIPMENT_CANCELLED: "The shipment is cancelled, so its charges cannot change",
  INVOICE_ISSUED:
    "An invoice was already issued for this shipment. Cancel it (after reversing its payments) before changing charges",
  PRICING_EXISTS:
    "Freight, handling or insurance charges already exist for this shipment. Use replaceExisting to recalculate them",
  NOTHING_TO_APPLY:
    "The service pricing gives no charge for this shipment (all amounts are 0). Check the service type pricing and the shipment weight",
} as const;
