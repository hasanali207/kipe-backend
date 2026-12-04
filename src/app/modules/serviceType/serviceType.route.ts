import { UserRole } from "@prisma/client";
import express from "express";
import auth from "../../middlewares/auth";
import validateRequest from "../../middlewares/validateRequest";
import { ServiceTypeControllers } from "./serviceType.controller";
import {
  calculateChargeSchema,
  createServiceTypeSchema,
  getAllServiceTypesSchema,
  serviceTypeIdParamSchema,
  updateServiceTypeSchema,
} from "./serviceType.validation";

const router = express.Router();

// Create service type with pricing rules
router.post(
  "/",
  auth(UserRole.OWNER, UserRole.ADMIN),
  validateRequest(createServiceTypeSchema),
  ServiceTypeControllers.createServiceType,
);

// Get all service types with pagination, search and filters
router.get(
  "/",
  auth(
    UserRole.OWNER,
    UserRole.ADMIN,
    UserRole.BRANCH_STAFF,
    UserRole.ACCOUNTANT,
  ),
  validateRequest(getAllServiceTypesSchema),
  ServiceTypeControllers.getAllServiceTypes,
);

// Preview freight / handling / insurance for a weight and declared value
router.post(
  "/:id/calculate",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF),
  validateRequest(calculateChargeSchema),
  ServiceTypeControllers.calculateCharge,
);

// Get service type details by ID
router.get(
  "/:id",
  auth(
    UserRole.OWNER,
    UserRole.ADMIN,
    UserRole.BRANCH_STAFF,
    UserRole.ACCOUNTANT,
  ),
  validateRequest(serviceTypeIdParamSchema),
  ServiceTypeControllers.getServiceTypeById,
);

// Update service type
router.patch(
  "/:id",
  auth(UserRole.OWNER, UserRole.ADMIN),
  validateRequest(updateServiceTypeSchema),
  ServiceTypeControllers.updateServiceType,
);

// Delete service type (blocked if shipments already use it)
router.delete(
  "/:id",
  auth(UserRole.OWNER, UserRole.ADMIN),
  validateRequest(serviceTypeIdParamSchema),
  ServiceTypeControllers.deleteServiceType,
);

export const ServiceTypeRoutes = router;
