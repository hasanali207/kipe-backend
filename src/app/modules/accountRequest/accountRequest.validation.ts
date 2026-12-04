import { z } from "zod";
import { MONTHLY_VOLUMES } from "./accountRequest.constant";

const text = (max: number) => z.string().trim().min(1, "Required").max(max);

export const createAccountRequestSchema = z.object({
  body: z.object({
    businessName: text(150),
    contactName: text(100),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email("Enter a valid email address")
      .max(150),
    // International numbers: + and 8 to 15 digits (spaces, dots, dashes allowed)
    phone: z
      .string()
      .trim()
      .refine(
        (value) => /^\+?\d{8,15}$/.test(value.replace(/[\s().-]/g, "")),
        "Enter a valid phone number",
      ),
    street: text(200),
    city: text(100),
    // region / province (e.g. Littoral) and postal code are optional outside the US
    state: z.string().trim().max(100).optional().default(""),
    zip: z.string().trim().max(20).optional().default(""),
    country: z.string().trim().max(100).optional(),
    monthlyVolume: z.enum(MONTHLY_VOLUMES).optional(),
    notes: z.string().trim().max(1000).optional(),
    turnstileToken: z.string().optional(),
  }),
});

export const listAccountRequestsSchema = z.object({
  query: z.object({
    status: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional(),
    searchTerm: z.string().trim().max(100).optional(),
    page: z.string().regex(/^\d+$/).optional(),
    limit: z.string().regex(/^\d+$/).optional(),
  }),
});

export const approveAccountRequestSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
  body: z
    .object({
      // link to this existing customer instead of creating one
      customerId: z.string().min(1).optional(),
    })
    .optional(),
});

export const rejectAccountRequestSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
  body: z.object({
    reason: z.string().trim().max(500).optional(),
    // email the applicant a polite "not approved" message
    notify: z.boolean().optional(),
  }),
});

export const accountRequestIdSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
});
