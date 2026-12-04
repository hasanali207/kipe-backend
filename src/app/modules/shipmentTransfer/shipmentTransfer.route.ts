import { UserRole } from "@prisma/client";
import express from "express";
import auth from "../../middlewares/auth";
import validateRequest from "../../middlewares/validateRequest";
import { ShipmentTransferControllers } from "./shipmentTransfer.controller";
import {
  cancelTransferSchema,
  createTransferSchema,
  getAllTransfersSchema,
  receiveTransferSchema,
  transferIdParamSchema,
  updateTransferSchema,
} from "./shipmentTransfer.validation";

const router = express.Router();

// Dispatch a shipment to another branch / hub
router.post(
  "/",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF),
  validateRequest(createTransferSchema),
  ShipmentTransferControllers.createTransfer,
);

// Get all transfers with pagination, search and filters
router.get(
  "/",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF),
  validateRequest(getAllTransfersSchema),
  ShipmentTransferControllers.getAllTransfers,
);

// Get transfer details by ID
router.get(
  "/:id",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF),
  validateRequest(transferIdParamSchema),
  ShipmentTransferControllers.getTransferById,
);

// Correct reference / notes while the transfer is on the way
router.patch(
  "/:id",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF),
  validateRequest(updateTransferSchema),
  ShipmentTransferControllers.updateTransfer,
);

// Receiving branch confirms arrival
router.patch(
  "/:id/receive",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF),
  validateRequest(receiveTransferSchema),
  ShipmentTransferControllers.receiveTransfer,
);

// Cancel a transfer that was sent by mistake
router.patch(
  "/:id/cancel",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF),
  validateRequest(cancelTransferSchema),
  ShipmentTransferControllers.cancelTransfer,
);

// Delete a cancelled transfer
router.delete(
  "/:id",
  auth(UserRole.OWNER, UserRole.ADMIN),
  validateRequest(transferIdParamSchema),
  ShipmentTransferControllers.deleteTransfer,
);

export const ShipmentTransferRoutes = router;
