import { UserRole } from "@prisma/client";
import express from "express";
import auth from "../../middlewares/auth";
import validateRequest from "../../middlewares/validateRequest";
import { ReportControllers } from "./report.controller";
import {
  dashboardSchema,
  exceptionsReportSchema,
  outstandingReportSchema,
  quickSearchSchema,
  revenueReportSchema,
  shipmentsReportSchema,
} from "./report.validation";

const router = express.Router();

// Dashboard numbers (branch staff only see their own branch)
router.get(
  "/dashboard",
  auth(
    UserRole.OWNER,
    UserRole.ADMIN,
    UserRole.BRANCH_STAFF,
    UserRole.ACCOUNTANT,
  ),
  validateRequest(dashboardSchema),
  ReportControllers.dashboard,
);

// Search box: tracking number, barcode, customer, phone, city, booking date
router.get(
  "/quick-search",
  auth(
    UserRole.OWNER,
    UserRole.ADMIN,
    UserRole.BRANCH_STAFF,
    UserRole.ACCOUNTANT,
  ),
  validateRequest(quickSearchSchema),
  ReportControllers.quickSearch,
);

// Reports: owner and admin.
// CSV / PDF are built in the browser from these same endpoints
// (exceptions and outstanding take ?all=true to return every row instead of one page).
router.get(
  "/shipments",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.ACCOUNTANT),
  validateRequest(shipmentsReportSchema),
  ReportControllers.shipmentsReport,
);

router.get(
  "/exceptions",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.ACCOUNTANT),
  validateRequest(exceptionsReportSchema),
  ReportControllers.exceptionsReport,
);

router.get(
  "/revenue",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.ACCOUNTANT),
  validateRequest(revenueReportSchema),
  ReportControllers.revenueReport,
);

router.get(
  "/outstanding",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.ACCOUNTANT),
  validateRequest(outstandingReportSchema),
  ReportControllers.outstandingReport,
);

export const ReportRoutes = router;
