import { UserRole } from "@prisma/client";
import express from "express";
import auth from "../../middlewares/auth";
import validateRequest from "../../middlewares/validateRequest";
import { NotificationControllers } from "./notification.controller";
import {
  getAllNotificationsSchema,
  notificationIdParamSchema,
  sendNotificationSchema,
} from "./notification.validation";

const router = express.Router();

// Send a notification for a shipment by hand
router.post(
  "/send",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF),
  validateRequest(sendNotificationSchema),
  NotificationControllers.sendNotification,
);

// Notification log with pagination, search, filters and status counts
router.get(
  "/",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF),
  validateRequest(getAllNotificationsSchema),
  NotificationControllers.getAllNotifications,
);

// One log entry (full message and error)
router.get(
  "/:id",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF),
  validateRequest(notificationIdParamSchema),
  NotificationControllers.getNotificationById,
);

// Try a failed message again
router.patch(
  "/:id/retry",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF),
  validateRequest(notificationIdParamSchema),
  NotificationControllers.retryNotification,
);

export const NotificationRoutes = router;
