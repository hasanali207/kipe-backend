// Company settings is a single-row table (id = "default")
export const COMPANY_SETTING_ID = "default";

export const COMPANY_SETTING_UPDATABLE_FIELDS = [
  "companyName",
  "logoUrl",
  "email",
  "phone",
  "address",
  "website",
  "defaultCurrency",
  "trackingPrefix",
  "invoicePrefix",
  "paymentPrefix",
  "customerPrefix",
  "trackingTitle",
  "trackingSubtitle",
  "trackingPrimaryColor",
  "trackingFooterText",
  "retentionDays",
] as const;

// Optional text columns: empty string is stored as null
export const COMPANY_SETTING_NULLABLE_FIELDS: readonly string[] = [
  "logoUrl",
  "email",
  "phone",
  "address",
  "website",
  "trackingTitle",
  "trackingSubtitle",
  "trackingPrimaryColor",
  "trackingFooterText",
];

// Prefixes are stored uppercase
export const COMPANY_SETTING_UPPERCASE_FIELDS: readonly string[] = [
  "defaultCurrency",
  "trackingPrefix",
  "invoicePrefix",
  "paymentPrefix",
  "customerPrefix",
];

// Only these fields are returned by the public (no login) endpoint
export const COMPANY_SETTING_PUBLIC_SELECT = {
  companyName: true,
  logoUrl: true,
  email: true,
  phone: true,
  website: true,
  trackingTitle: true,
  trackingSubtitle: true,
  trackingPrimaryColor: true,
  trackingFooterText: true,
} as const;

export const DEFAULT_COMPANY_SETTING = {
  companyName: "Always in Logistics",
  defaultCurrency: "USD",
  trackingPrefix: "AIL",
  invoicePrefix: "INV",
  paymentPrefix: "PAY",
  customerPrefix: "CUS",
  trackingTitle: "Track your shipment",
  trackingSubtitle: "Enter your tracking number to see the latest status.",
} as const;

export const CompanySettingMessages = {
  RETRIEVED: "Company settings retrieved successfully",
  PUBLIC_RETRIEVED: "Company branding retrieved successfully",
  UPDATED: "Company settings updated successfully",
} as const;
