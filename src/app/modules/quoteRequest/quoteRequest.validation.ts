import { z } from "zod";
import { QUOTE_SERVICES, QUOTE_STATUSES } from "./quoteRequest.constant";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((value) => (value ? value : null));

// numbers may arrive as text from a form: "500", "1 200,5"
const optionalNumber = (max: number) =>
  z
    .union([z.number(), z.string()])
    .optional()
    .nullable()
    .transform((value, ctx) => {
      if (value === undefined || value === null || value === "") return null;

      const parsed =
        typeof value === "number"
          ? value
          : Number(String(value).replace(/\s/g, "").replace(",", "."));

      if (!Number.isFinite(parsed) || parsed < 0 || parsed > max) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Enter a valid number",
        });
        return z.NEVER;
      }

      return parsed;
    });

// International numbers: + and 8 to 15 digits (spaces, dots, dashes, brackets allowed)
const phone = z
  .string()
  .trim()
  .min(1, "Phone number is required")
  .max(30)
  .refine((value) => /^\+?\d{8,15}$/.test(value.replace(/[\s().-]/g, "")), {
    message: "Enter a valid phone number",
  });

export const createQuoteRequestSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2, "Name is required").max(120),
    companyName: optionalText(150),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email("Enter a valid email address")
      .max(150)
      .optional()
      .nullable()
      .or(z.literal("").transform(() => null)),
    phone,
    service: z.enum(QUOTE_SERVICES, { message: "Choose a service" }),
    origin: optionalText(150),
    destination: optionalText(150),
    weightKg: optionalNumber(10_000_000),
    volumeM3: optionalNumber(100_000),
    packageCount: optionalNumber(1_000_000),
    goodsDescription: optionalText(300),
    details: optionalText(3000),
    preferredDate: z
      .string()
      .trim()
      .optional()
      .nullable()
      .refine(
        (value) => !value || !Number.isNaN(Date.parse(value)),
        "Enter a valid date",
      ),
    locale: z
      .string()
      .trim()
      .toUpperCase()
      .optional()
      .transform((value) => (value === "EN" ? "EN" : "FR")),
    source: optionalText(200),
    // honeypot: real visitors never fill this hidden field
    website: z.string().optional(),
    turnstileToken: z.string().optional(),
    // "quote" form (old name) = service; still accepted from older pages
    type: z.string().optional(),
    qty: z.union([z.number(), z.string()]).optional(),
  }),
});

export const listQuoteRequestsSchema = z.object({
  query: z.object({
    searchTerm: z.string().trim().max(100).optional(),
    status: z.enum(QUOTE_STATUSES).optional(),
    service: z.enum(QUOTE_SERVICES).optional(),
    assignedToId: z.string().trim().max(60).optional(),
    mine: z.enum(["true", "false"]).optional(),
    open: z.enum(["true", "false"]).optional(),
    fromDate: z.string().trim().optional(),
    toDate: z.string().trim().optional(),
    page: z.string().regex(/^\d+$/).optional(),
    limit: z.string().regex(/^\d+$/).optional(),
    sortBy: z.string().optional(),
    sortOrder: z.enum(["asc", "desc"]).optional(),
  }),
});

export const quoteRequestIdSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
});

export const updateQuoteRequestSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
  body: z
    .object({
      status: z.enum(QUOTE_STATUSES).optional(),
      assignedToId: z
        .string()
        .trim()
        .max(60)
        .optional()
        .nullable()
        .or(z.literal("").transform(() => null)),
      quotedAmount: optionalNumber(1_000_000_000_000),
      currency: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[A-Z]{3}$/, "Use a 3-letter currency, e.g. XAF")
        .optional()
        .nullable()
        .or(z.literal("").transform(() => null)),
      internalNotes: optionalText(5000),
      lostReason: optionalText(500),
      // staff may correct what the visitor typed
      name: z.string().trim().min(2).max(120).optional(),
      companyName: optionalText(150),
      email: z
        .string()
        .trim()
        .toLowerCase()
        .email("Enter a valid email address")
        .max(150)
        .optional()
        .nullable()
        .or(z.literal("").transform(() => null)),
      phone: phone.optional(),
      service: z.enum(QUOTE_SERVICES).optional(),
      origin: optionalText(150),
      destination: optionalText(150),
      weightKg: optionalNumber(10_000_000),
      volumeM3: optionalNumber(100_000),
      packageCount: optionalNumber(1_000_000),
      goodsDescription: optionalText(300),
      details: optionalText(3000),
    })
    .refine((body) => Object.keys(body).length > 0, "Nothing to update"),
});

export const convertQuoteRequestSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
  body: z
    .object({
      // link to this existing customer instead of creating a new one
      customerId: z.string().min(1).optional(),
    })
    .optional(),
});

export type TCreateQuoteRequestPayload = z.infer<
  typeof createQuoteRequestSchema
>["body"];
export type TUpdateQuoteRequestPayload = z.infer<
  typeof updateQuoteRequestSchema
>["body"];
