import { z } from "zod";

const dateString = (label: string) =>
  z
    .string({ error: `${label} must be a date` })
    .refine((value) => !Number.isNaN(Date.parse(value)), {
      error: `${label} must be a valid date`,
    });

const filters = {
  searchTerm: z.string().optional(),
  entity: z.string().optional(),
  action: z.string().optional(),
  userId: z.string().optional(),
  entityId: z.string().optional(),
  from: dateString("from").optional(),
  to: dateString("to").optional(),
};

// ===============================
// GET ALL (query)
// ===============================
export const getAllAuditLogsSchema = z.object({
  query: z.object({
    ...filters,
    page: z.string().regex(/^\d+$/, "page must be a number").optional(),
    limit: z.string().regex(/^\d+$/, "limit must be a number").optional(),
    sortBy: z.string().optional(),
    sortOrder: z
      .enum(["asc", "desc"], { error: "sortOrder must be asc or desc" })
      .optional(),
  }),
});

// ===============================
// EXPORT (same filters, no pagination)
// ===============================
export const exportAuditLogsSchema = z.object({
  query: z.object({ ...filters }),
});

// ===============================
// GET BY ID (params)
// ===============================
export const auditLogIdParamSchema = z.object({
  params: z.object({
    id: z.string().min(1, "Audit log id is required"),
  }),
});

// ===============================
// PURGE EXPIRED (older than the retention period of the company settings)
// ===============================
export const purgeAuditLogsSchema = z.object({
  body: z.object({
    // true (default) only counts what would be deleted
    dryRun: z.boolean({ error: "dryRun must be true or false" }).optional(),
  }),
});

export type TPurgeAuditLogsPayload = z.infer<typeof purgeAuditLogsSchema>["body"];
