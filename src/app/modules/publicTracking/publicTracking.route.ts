import express from "express";
import validateRequest from "../../middlewares/validateRequest";
import { PublicTrackingControllers } from "./publicTracking.controller";
import { trackingRateLimit } from "./publicTracking.rateLimit";
import { trackShipmentSchema } from "./publicTracking.validation";

const router = express.Router();

// PUBLIC routes: no auth() here on purpose. Both are rate limited per IP.

// Branding + status flow for the tracking page
router.get("/config", trackingRateLimit, PublicTrackingControllers.getTrackingConfig);

// Track by tracking number or package barcode
router.get(
  "/:number",
  trackingRateLimit,
  validateRequest(trackShipmentSchema),
  PublicTrackingControllers.trackShipment,
);

export const PublicTrackingRoutes = router;
