import { UserRole } from "@prisma/client";
import express from "express";
import auth from "../../middlewares/auth";
import validateRequest from "../../middlewares/validateRequest";
import { WarehouseLocationControllers } from "./warehouseLocation.controller";
import {
  createWarehouseLocationSchema,
  getAllWarehouseLocationsSchema,
  updateWarehouseLocationSchema,
  warehouseLocationIdParamSchema,
} from "./warehouseLocation.validation";

const router = express.Router();

// Create bin / shelf location inside a branch or warehouse
router.post(
  "/",
  auth(UserRole.OWNER, UserRole.ADMIN),
  validateRequest(createWarehouseLocationSchema),
  WarehouseLocationControllers.createWarehouseLocation,
);

// Get all locations with pagination, search and filters (branchId, isActive)
router.get(
  "/",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF),
  validateRequest(getAllWarehouseLocationsSchema),
  WarehouseLocationControllers.getAllWarehouseLocations,
);

// Get location details by ID
router.get(
  "/:id",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF),
  validateRequest(warehouseLocationIdParamSchema),
  WarehouseLocationControllers.getWarehouseLocationById,
);

// Update location (code, description, isActive)
router.patch(
  "/:id",
  auth(UserRole.OWNER, UserRole.ADMIN),
  validateRequest(updateWarehouseLocationSchema),
  WarehouseLocationControllers.updateWarehouseLocation,
);

// Delete location (blocked while packages are stored in it)
router.delete(
  "/:id",
  auth(UserRole.OWNER, UserRole.ADMIN),
  validateRequest(warehouseLocationIdParamSchema),
  WarehouseLocationControllers.deleteWarehouseLocation,
);

export const WarehouseLocationRoutes = router;
