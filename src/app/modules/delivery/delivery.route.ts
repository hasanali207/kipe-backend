import { UserRole } from "@prisma/client";
import express from "express";
import auth from "../../middlewares/auth";
import validateRequest from "../../middlewares/validateRequest";
import { DeliveryControllers } from "./delivery.controller";
import {
  cancelDeliverySchema,
  createDeliverySchema,
  deliveryAttemptSchema,
  deliveryIdParamSchema,
  getAllDeliveriesSchema,
  getDriversSchema,
  updateDeliverySchema,
} from "./delivery.validation";

const router = express.Router();

// Assign a delivery to delivery staff or a delivery partner
router.post(
  "/",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF),
  validateRequest(createDeliverySchema),
  DeliveryControllers.createDelivery,
);

// Get all deliveries (delivery staff only see their own)
router.get(
  "/",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF, UserRole.DELIVERY_STAFF),
  validateRequest(getAllDeliveriesSchema),
  DeliveryControllers.getAllDeliveries,
);

// Counts per status
router.get(
  "/summary",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF, UserRole.DELIVERY_STAFF),
  DeliveryControllers.getDeliverySummary,
);

// Active delivery staff for the assign dropdown
router.get(
  "/drivers",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF),
  validateRequest(getDriversSchema),
  DeliveryControllers.getDrivers,
);

// Get delivery details by ID (attempts and proof of delivery)
router.get(
  "/:id",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF, UserRole.DELIVERY_STAFF),
  validateRequest(deliveryIdParamSchema),
  DeliveryControllers.getDeliveryById,
);

// Change driver, partner, vehicle, planned date or notes
router.patch(
  "/:id",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF),
  validateRequest(updateDeliverySchema),
  DeliveryControllers.updateDelivery,
);

// Out for delivery (also to try again after a failed attempt)
router.patch(
  "/:id/start",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF, UserRole.DELIVERY_STAFF),
  validateRequest(deliveryIdParamSchema),
  DeliveryControllers.startDelivery,
);

// Record a delivery attempt: success with proof, or failure with a reason
router.post(
  "/:id/attempts",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF, UserRole.DELIVERY_STAFF),
  validateRequest(deliveryAttemptSchema),
  DeliveryControllers.recordAttempt,
);

// Cancel a delivery that is not finished
router.patch(
  "/:id/cancel",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF),
  validateRequest(cancelDeliverySchema),
  DeliveryControllers.cancelDelivery,
);

// Delete a delivery that was never attempted
router.delete(
  "/:id",
  auth(UserRole.OWNER, UserRole.ADMIN),
  validateRequest(deliveryIdParamSchema),
  DeliveryControllers.deleteDelivery,
);

export const DeliveryRoutes = router;
