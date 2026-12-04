// Query params accepted by GET /audit-logs and /audit-logs/export (besides pagination options)
export const AUDIT_LOG_FILTERABLE_FIELDS = [
  "searchTerm",
  "entity",
  "action",
  "userId",
  "entityId",
  "from",
  "to",
] as const;

export const AUDIT_LOG_SORTABLE_FIELDS = ["createdAt", "action", "entity"];

// Most rows in one CSV export
export const MAX_EXPORT_ROWS = 10000;

export const AuditLogMessages = {
  RETRIEVED_ALL: "Audit logs retrieved successfully",
  RETRIEVED: "Audit log retrieved successfully",
  FACETS: "Audit log filters retrieved successfully",
  PURGE_PREVIEW: "Expired audit logs counted. Nothing was deleted",
  PURGED: "Expired audit logs deleted successfully",
  NOT_FOUND: "Audit log not found",
  NO_RETENTION:
    "No retention period is set. Set 'Data retention (days)' in the company settings first",
} as const;
