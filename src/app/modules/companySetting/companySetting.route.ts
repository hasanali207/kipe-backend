import { UserRole } from "@prisma/client";
import express from "express";
import auth from "../../middlewares/auth";
import validateRequest from "../../middlewares/validateRequest";
import { CompanySettingControllers } from "./companySetting.controller";
import { updateCompanySettingSchema } from "./companySetting.validation";

const router = express.Router();

// Public branding for the tracking page (no login, safe fields only)
router.get("/public", CompanySettingControllers.getPublicCompanySetting);

// Get company settings
router.get(
  "/",
  auth(
    UserRole.OWNER,
    UserRole.ADMIN,
    UserRole.BRANCH_STAFF,
    UserRole.DELIVERY_STAFF,
    UserRole.ACCOUNTANT,
  ),
  CompanySettingControllers.getCompanySetting,
);

// Update company settings (owner only)
router.patch(
  "/",
  auth(UserRole.OWNER),
  validateRequest(updateCompanySettingSchema),
  CompanySettingControllers.updateCompanySetting,
);

export const CompanySettingRoutes = router;
