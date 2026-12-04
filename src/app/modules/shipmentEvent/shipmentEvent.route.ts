import { UserRole } from "@prisma/client";
import express from "express";
import auth from "../../middlewares/auth";
import validateRequest from "../../middlewares/validateRequest";
import { ShipmentEventControllers } from "./shipmentEvent.controller";
import {
  bulkScanSchema,
  createShipmentEventSchema,
  getAllShipmentEventsSchema,
  scanShipmentSchema,
  shipmentEventIdParamSchema,
  updateShipmentEventSchema,
} from "./shipmentEvent.validation";

const router = express.Router();

// Scan screen: one code -> status update
router.post(
  "/scan",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF),
  validateRequest(scanShipmentSchema),
  ShipmentEventControllers.scanShipment,
);

// Scan screen: many codes -> same status update
router.post(
  "/scan/bulk",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF),
  validateRequest(bulkScanSchema),
  ShipmentEventControllers.bulkScan,
);

// Add a note-only event to a shipment's history
router.post(
  "/",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF),
  validateRequest(createShipmentEventSchema),
  ShipmentEventControllers.createShipmentEvent,
);

// Get all events with pagination, search and filters
router.get(
  "/",
  auth(
    UserRole.OWNER,
    UserRole.ADMIN,
    UserRole.BRANCH_STAFF,
    UserRole.ACCOUNTANT,
  ),
  validateRequest(getAllShipmentEventsSchema),
  ShipmentEventControllers.getAllShipmentEvents,
);

// Get event details by ID
router.get(
  "/:id",
  auth(
    UserRole.OWNER,
    UserRole.ADMIN,
    UserRole.BRANCH_STAFF,
    UserRole.ACCOUNTANT,
  ),
  validateRequest(shipmentEventIdParamSchema),
  ShipmentEventControllers.getShipmentEventById,
);

// Correct an event's wording or visibility (history itself is never deleted)
router.patch(
  "/:id",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF),
  validateRequest(updateShipmentEventSchema),
  ShipmentEventControllers.updateShipmentEvent,
);

export const ShipmentEventRoutes = router;
