// =====================================================================
// Quote requests ("Obtenez une cotation") sent from the public website.
// =====================================================================

export const QUOTE_STATUSES = [
  "NEW",
  "CONTACTED",
  "QUOTED",
  "WON",
  "LOST",
  "SPAM",
] as const;
export type QuoteStatusValue = (typeof QUOTE_STATUSES)[number];

// open = still needs work; closed = finished
export const OPEN_STATUSES: QuoteStatusValue[] = ["NEW", "CONTACTED", "QUOTED"];
export const CLOSED_STATUSES: QuoteStatusValue[] = ["WON", "LOST", "SPAM"];

export const QUOTE_SERVICES = [
  "AIR",
  "SEA",
  "ROAD",
  "CUSTOMS",
  "LOGISTICS",
  "PURCHASE",
  "OTHER",
] as const;
export type QuoteServiceValue = (typeof QUOTE_SERVICES)[number];

export const QUOTE_SERVICE_LABEL: Record<
  QuoteServiceValue,
  { EN: string; FR: string }
> = {
  AIR: { EN: "Air Cargo", FR: "Air Cargo" },
  SEA: { EN: "Sea Groupage", FR: "Groupage Maritime" },
  ROAD: { EN: "Road Transport", FR: "Transport Routier" },
  CUSTOMS: { EN: "Transit & Customs", FR: "Transit – Douane" },
  LOGISTICS: { EN: "Logistics / Warehousing", FR: "Logistique / Entreposage" },
  PURCHASE: { EN: "Purchasing Center", FR: "Centrale d'Achat" },
  OTHER: { EN: "Other", FR: "Autre" },
};

export const QUOTE_FILTERABLE_FIELDS = [
  "searchTerm",
  "status",
  "service",
  "assignedToId",
  "mine",
  "open",
  "fromDate",
  "toDate",
] as const;

export const QUOTE_SEARCHABLE_FIELDS = [
  "quoteNumber",
  "name",
  "companyName",
  "email",
  "phone",
  "origin",
  "destination",
  "goodsDescription",
] as const;

export const QUOTE_SORTABLE_FIELDS = [
  "createdAt",
  "updatedAt",
  "status",
  "quoteNumber",
  "name",
];

// Sequence row + prefix for DEV-000001 ("devis")
export const QUOTE_SEQUENCE_KEY = "quote-number";
export const QUOTE_PREFIX = "DEV";

// Same IP: more requests than this in 24 hours are quietly ignored
export const MAX_QUOTES_PER_IP_PER_DAY = 10;

// Same phone + service again within this time = the same request (double click, refresh)
export const DUPLICATE_WINDOW_MS = 10 * 60 * 1000;

// MUST be the key the customer module uses for customer numbers
export const CUSTOMER_SEQUENCE_KEY = "customer-number";

export const QuoteRequestMessages = {
  SUBMITTED_EN:
    "Thank you! We received your request and will contact you shortly.",
  SUBMITTED_FR:
    "Merci ! Nous avons bien reçu votre demande et vous recontacterons rapidement.",
  RETRIEVED_ALL: "Quote requests retrieved successfully",
  RETRIEVED: "Quote request retrieved successfully",
  STATS: "Quote request statistics retrieved successfully",
  UPDATED: "Quote request updated successfully",
  CONVERTED: "Customer created from the quote request",
  LINKED: "Quote request linked to the customer",
  DELETED: "Quote request deleted successfully",
  NOT_FOUND: "Quote request not found",
  ALREADY_CUSTOMER: "This quote request is already linked to a customer",
  ASSIGNEE_INVALID: "Assign the request to an active staff member",
  CUSTOMER_NOT_FOUND: "Customer not found",
} as const;
