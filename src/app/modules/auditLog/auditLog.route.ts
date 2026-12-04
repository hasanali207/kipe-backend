import { UserRole } from "@prisma/client";
import express from "express";
import auth from "../../middlewares/auth";
import validateRequest from "../../middlewares/validateRequest";
import { AuditLogControllers } from "./auditLog.controller";
import {
  auditLogIdParamSchema,
  exportAuditLogsSchema,
  getAllAuditLogsSchema,
  purgeAuditLogsSchema,
} from "./auditLog.validation";

const router = express.Router();

// The audit trail is read-only: there is no create, update or delete.

// Get all audit logs with pagination, search and filters
router.get(
  "/",
  auth(UserRole.OWNER, UserRole.ADMIN),
  validateRequest(getAllAuditLogsSchema),
  AuditLogControllers.getAllAuditLogs,
);

// Entities and actions that exist in the log (for the filter dropdowns)
router.get("/facets", auth(UserRole.OWNER, UserRole.ADMIN), AuditLogControllers.getFacets);

// Download the filtered logs as CSV
router.get(
  "/export",
  auth(UserRole.OWNER, UserRole.ADMIN),
  validateRequest(exportAuditLogsSchema),
  AuditLogControllers.exportAuditLogs,
);

// Retention policy: count (default) or delete the logs older than the retention period
router.post(
  "/purge-expired",
  auth(UserRole.OWNER),
  validateRequest(purgeAuditLogsSchema),
  AuditLogControllers.purgeExpired,
);

// Get one audit log with its old and new values
router.get(
  "/:id",
  auth(UserRole.OWNER, UserRole.ADMIN),
  validateRequest(auditLogIdParamSchema),
  AuditLogControllers.getAuditLogById,
);

export const AuditLogRoutes = router;
