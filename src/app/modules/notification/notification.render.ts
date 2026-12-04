// Placeholders that can be used inside a template: {{trackingNumber}}
export const ALLOWED_PLACEHOLDERS = [
  "trackingNumber",
  "status",
  "senderName",
  "receiverName",
  "originCity",
  "destinationCity",
  "expectedDeliveryDate",
  "trackingUrl",
  "companyName",
] as const;

export type TemplateVariables = Record<(typeof ALLOWED_PLACEHOLDERS)[number], string>;

const PLACEHOLDER_PATTERN = /{{\s*([A-Za-z0-9_]+)\s*}}/g;

// Replaces every {{name}} with its value (unknown or missing -> empty)
export const renderTemplate = (text: string, variables: Partial<TemplateVariables>) =>
  text.replace(PLACEHOLDER_PATTERN, (_match, key: string) => {
    const value = (variables as Record<string, string | undefined>)[key];
    return value ?? "";
  });

// Placeholders in the text that are not in the allowed list (typos)
export const findInvalidPlaceholders = (text: string) => {
  const invalid = new Set<string>();

  for (const match of text.matchAll(PLACEHOLDER_PATTERN)) {
    if (!(ALLOWED_PLACEHOLDERS as readonly string[]).includes(match[1])) {
      invalid.add(match[1]);
    }
  }

  return [...invalid];
};

// Used by the template preview when no shipment is chosen
export const SAMPLE_VARIABLES: TemplateVariables = {
  trackingNumber: "AIL-000123K7Q",
  status: "In transit",
  senderName: "Abdul Karim",
  receiverName: "Fatema Begum",
  originCity: "Dhaka",
  destinationCity: "Chattogram",
  expectedDeliveryDate: "20 Dec 2026",
  trackingUrl: "https://example.com/track?number=AIL-000123K7Q",
  companyName: "Always in Logistics",
};
