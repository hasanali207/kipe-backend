import { UserRole } from "@prisma/client";
import express from "express";
import auth from "../../middlewares/auth";
import validateRequest from "../../middlewares/validateRequest";
import { NotificationTemplateControllers } from "./notificationTemplate.controller";
import {
  createTemplateSchema,
  getAllTemplatesSchema,
  previewTemplateSchema,
  templateIdParamSchema,
  testTemplateSchema,
  updateTemplateSchema,
} from "./notificationTemplate.validation";

const router = express.Router();

// Create a template for an event and channel
router.post(
  "/",
  auth(UserRole.OWNER, UserRole.ADMIN),
  validateRequest(createTemplateSchema),
  NotificationTemplateControllers.createTemplate,
);

// Get all templates (the standard ones are created on first use)
router.get(
  "/",
  auth(UserRole.OWNER, UserRole.ADMIN),
  validateRequest(getAllTemplatesSchema),
  NotificationTemplateControllers.getAllTemplates,
);

// Placeholders that can be used in a template
router.get(
  "/placeholders",
  auth(UserRole.OWNER, UserRole.ADMIN),
  NotificationTemplateControllers.getPlaceholders,
);

// Get template by ID
router.get(
  "/:id",
  auth(UserRole.OWNER, UserRole.ADMIN),
  validateRequest(templateIdParamSchema),
  NotificationTemplateControllers.getTemplateById,
);

// Show how the template looks (nothing is sent)
router.post(
  "/:id/preview",
  auth(UserRole.OWNER, UserRole.ADMIN),
  validateRequest(previewTemplateSchema),
  NotificationTemplateControllers.previewTemplate,
);

// Send a test message with sample data
router.post(
  "/:id/test",
  auth(UserRole.OWNER, UserRole.ADMIN),
  validateRequest(testTemplateSchema),
  NotificationTemplateControllers.testTemplate,
);

// Update subject, body or active switch
router.patch(
  "/:id",
  auth(UserRole.OWNER, UserRole.ADMIN),
  validateRequest(updateTemplateSchema),
  NotificationTemplateControllers.updateTemplate,
);

// Delete a template
router.delete(
  "/:id",
  auth(UserRole.OWNER, UserRole.ADMIN),
  validateRequest(templateIdParamSchema),
  NotificationTemplateControllers.deleteTemplate,
);

export const NotificationTemplateRoutes = router;
