import { z } from "zod";
import { WEBSITE_ICONS } from "./website.constant";

const LOCALES = ["FR", "EN"] as const; // keep in step with `enum Locale` in the schema

// empty string from a form = clear the field
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((value) => (value ? value : null));

// https://... or a path on the site ("/tracking"); no javascript: links
const link = z
  .string()
  .trim()
  .max(500)
  .refine(
    (value) =>
      value === "" ||
      value.startsWith("/") ||
      /^https?:\/\//i.test(value) ||
      /^(mailto|tel):/i.test(value),
    {
      message: "Use a full https:// link or a page path like /tracking",
    },
  )
  .optional()
  .nullable()
  .transform((value) => (value ? value : null));

const color = z
  .string()
  .trim()
  .regex(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i, "Use a color like #2563eb")
  .optional()
  .nullable()
  .or(z.literal("").transform(() => null));

const item = z.object({
  icon: z
    .enum(WEBSITE_ICONS)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  title: z.string().trim().max(150).optional(),
  text: z.string().trim().max(600).optional(),
  value: z.string().trim().max(40).optional(),
  imageUrl: link,
  url: link,
});

export const publicWebsiteSchema = z.object({
  query: z.object({ locale: z.enum(LOCALES).optional() }),
});

export const updateSettingsSchema = z.object({
  body: z.object({
    // stored in CompanySetting (shared with emails / invoices)
    companyName: z
      .string()
      .trim()
      .min(1, "Company name is required")
      .max(120)
      .optional(),
    logoUrl: link,
    email: z
      .string()
      .trim()
      .email("Enter a valid email")
      .max(150)
      .optional()
      .nullable()
      .or(z.literal("").transform(() => null)),
    phone: optionalText(40),
    address: optionalText(300),
    website: link,

    // stored in WebsiteSetting
    logoDarkUrl: link,
    faviconUrl: link,
    primaryColor: color,
    secondaryColor: color,
    whatsapp: optionalText(40),
    businessHours: optionalText(200),
    mapEmbedUrl: z
      .string()
      .trim()
      .max(2000)
      .refine(
        (value) =>
          value === "" || value.startsWith("https://www.google.com/maps/embed"),
        {
          message: "Paste the link from Google Maps → Share → Embed a map",
        },
      )
      .optional()
      .nullable()
      .transform((value) => (value ? value : null)),
    socialLinks: z
      .object({
        facebook: link,
        instagram: link,
        linkedin: link,
        x: link,
        youtube: link,
        tiktok: link,
      })
      .partial()
      .optional()
      .nullable(),
    metaTitle: optionalText(70),
    metaDescription: optionalText(160),
    metaKeywords: optionalText(300),
    ogImageUrl: link,
    googleAnalyticsId: z
      .string()
      .trim()
      .regex(/^G-[A-Z0-9]{4,20}$/, "Looks like G-XXXXXXXXXX")
      .optional()
      .nullable()
      .or(z.literal("").transform(() => null)),
  }),
});

export const upsertSectionSchema = z.object({
  params: z.object({ key: z.string().min(1).max(60) }),
  query: z.object({ locale: z.enum(LOCALES).optional() }),
  body: z.object({
    title: optionalText(200),
    subtitle: optionalText(400),
    body: optionalText(5000),
    imageUrl: link,
    buttonText: optionalText(60),
    buttonUrl: link,
    items: z.array(item).max(20).optional().nullable(),
    isVisible: z.boolean().optional(),
  }),
});

export const resetSectionSchema = z.object({
  params: z.object({ key: z.string().min(1).max(60) }),
  query: z.object({ locale: z.enum(LOCALES).optional() }),
});

export const mediaIdSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
});
