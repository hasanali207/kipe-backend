import { UserRole } from "@prisma/client";
import express from "express";
import auth from "../../middlewares/auth";
import validateRequest from "../../middlewares/validateRequest";
import { ChargeControllers } from "./charge.controller";
import {
  applyServicePricingSchema,
  chargeIdParamSchema,
  createChargeSchema,
  getAllChargesSchema,
  updateChargeSchema,
} from "./charge.validation";

const router = express.Router();

// Add a charge (freight, handling, packaging, insurance, other) to a shipment
router.post(
  "/",
  auth(
    UserRole.OWNER,
    UserRole.ADMIN,
    UserRole.BRANCH_STAFF,
    UserRole.ACCOUNTANT,
  ),
  validateRequest(createChargeSchema),
  ChargeControllers.createCharge,
);

// Calculate freight, handling and insurance from the shipment's service type
router.post(
  "/apply-service-pricing",
  auth(
    UserRole.OWNER,
    UserRole.ADMIN,
    UserRole.BRANCH_STAFF,
    UserRole.ACCOUNTANT,
  ),
  validateRequest(applyServicePricingSchema),
  ChargeControllers.applyServicePricing,
);

// Get all charges with pagination, search and filters
router.get(
  "/",
  auth(
    UserRole.OWNER,
    UserRole.ADMIN,
    UserRole.BRANCH_STAFF,
    UserRole.ACCOUNTANT,
  ),
  validateRequest(getAllChargesSchema),
  ChargeControllers.getAllCharges,
);

// Get charge by ID
router.get(
  "/:id",
  auth(
    UserRole.OWNER,
    UserRole.ADMIN,
    UserRole.BRANCH_STAFF,
    UserRole.ACCOUNTANT,
  ),
  validateRequest(chargeIdParamSchema),
  ChargeControllers.getChargeById,
);

// Update a charge
router.patch(
  "/:id",
  auth(
    UserRole.OWNER,
    UserRole.ADMIN,
    UserRole.BRANCH_STAFF,
    UserRole.ACCOUNTANT,
  ),
  validateRequest(updateChargeSchema),
  ChargeControllers.updateCharge,
);

// Delete a charge
router.delete(
  "/:id",
  auth(UserRole.OWNER, UserRole.ADMIN),
  validateRequest(chargeIdParamSchema),
  ChargeControllers.deleteCharge,
);

export const ChargeRoutes = router;
