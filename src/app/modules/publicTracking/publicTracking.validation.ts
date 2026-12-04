import { z } from "zod";

// ===============================
// TRACK (params). A tracking number or a package barcode.
// ===============================
export const trackShipmentSchema = z.object({
  params: z.object({
    number: z
      .string({ error: "Tracking number is required" })
      .trim()
      .min(6, "Enter a valid tracking number")
      .max(40, "Enter a valid tracking number")
      .regex(/^[A-Za-z0-9-]+$/, "Enter a valid tracking number (letters, numbers and dashes)"),
  }),
});
