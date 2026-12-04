import { UserRole } from "@prisma/client";
import express from "express";
import auth from "../../middlewares/auth";
import validateRequest from "../../middlewares/validateRequest";
import { StatusSettingControllers } from "./statusSetting.controller";
import {
  getAllStatusSettingsSchema,
  statusSettingIdParamSchema,
  updateStatusSettingSchema,
} from "./statusSetting.validation";

const router = express.Router();

// Public status flow for the tracking page (no login)
router.get("/public", StatusSettingControllers.getPublicStatusFlow);

// Get all status settings (created automatically on first use)
router.get(
  "/",
  auth(
    UserRole.OWNER,
    UserRole.ADMIN,
    UserRole.BRANCH_STAFF,
    UserRole.DELIVERY_STAFF,
    UserRole.ACCOUNTANT,
  ),
  validateRequest(getAllStatusSettingsSchema),
  StatusSettingControllers.getAllStatusSettings,
);

// Get status setting by ID
router.get(
  "/:id",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.ACCOUNTANT),
  validateRequest(statusSettingIdParamSchema),
  StatusSettingControllers.getStatusSettingById,
);

// Reset one status back to its default label, color and order
router.patch(
  "/:id/reset",
  auth(UserRole.OWNER, UserRole.ADMIN),
  validateRequest(statusSettingIdParamSchema),
  StatusSettingControllers.resetStatusSetting,
);

// Update label, public label, color, order, visibility, notifications
router.patch(
  "/:id",
  auth(UserRole.OWNER, UserRole.ADMIN),
  validateRequest(updateStatusSettingSchema),
  StatusSettingControllers.updateStatusSetting,
);

export const StatusSettingRoutes = router;
