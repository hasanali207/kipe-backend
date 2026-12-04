import { UserRole } from "@prisma/client";
import express from "express";
import auth from "../../middlewares/auth";
import validateRequest from "../../middlewares/validateRequest";
import { ShipmentControllers } from "./shipment.controller";
import {
  cancelShipmentSchema,
  createShipmentSchema,
  getAllShipmentsSchema,
  shipmentIdParamSchema,
  shipmentLookupSchema,
  updateShipmentSchema,
  updateShipmentStatusSchema,
} from "./shipment.validation";

const router = express.Router();

// Create shipment (booked, or draft with saveAsDraft: true)
router.post(
  "/",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF),
  validateRequest(createShipmentSchema),
  ShipmentControllers.createShipment,
);

// Get all shipments with pagination, search and filters
// (driver: shipments of their deliveries; customer: their own, without internal fields)
router.get(
  "/",
  auth(
    UserRole.OWNER,
    UserRole.ADMIN,
    UserRole.BRANCH_STAFF,
    UserRole.DELIVERY_STAFF,
    UserRole.CUSTOMER,
    UserRole.ACCOUNTANT,
  ),
  validateRequest(getAllShipmentsSchema),
  ShipmentControllers.getAllShipments,
);

// Scan screen: find by tracking number, manual reference or package barcode
router.get(
  "/lookup/:code",
  auth(
    UserRole.OWNER,
    UserRole.ADMIN,
    UserRole.BRANCH_STAFF,
    UserRole.DELIVERY_STAFF,
    UserRole.ACCOUNTANT,
  ),
  validateRequest(shipmentLookupSchema),
  ShipmentControllers.lookupShipment,
);

// Get shipment details by ID (packages, tracking history, charges, invoices)
router.get(
  "/:id",
  auth(
    UserRole.OWNER,
    UserRole.ADMIN,
    UserRole.BRANCH_STAFF,
    UserRole.DELIVERY_STAFF,
    UserRole.CUSTOMER,
    UserRole.ACCOUNTANT,
  ),
  validateRequest(shipmentIdParamSchema),
  ShipmentControllers.getShipmentById,
);

// Update shipment details
router.patch(
  "/:id",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF),
  validateRequest(updateShipmentSchema),
  ShipmentControllers.updateShipment,
);

// Book a draft shipment
router.patch(
  "/:id/book",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF),
  validateRequest(shipmentIdParamSchema),
  ShipmentControllers.bookShipment,
);

// Confirm a booked shipment
router.patch(
  "/:id/confirm",
  auth(UserRole.OWNER, UserRole.ADMIN),
  validateRequest(shipmentIdParamSchema),
  ShipmentControllers.confirmShipment,
);

// Update shipment status (adds a tracking event)
router.patch(
  "/:id/status",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF),
  validateRequest(updateShipmentStatusSchema),
  ShipmentControllers.updateShipmentStatus,
);

// Cancel shipment
router.patch(
  "/:id/cancel",
  auth(UserRole.OWNER, UserRole.ADMIN),
  validateRequest(cancelShipmentSchema),
  ShipmentControllers.cancelShipment,
);

// Delete shipment (drafts only)
router.delete(
  "/:id",
  auth(UserRole.OWNER, UserRole.ADMIN),
  validateRequest(shipmentIdParamSchema),
  ShipmentControllers.deleteShipment,
);

export const ShipmentRoutes = router;
