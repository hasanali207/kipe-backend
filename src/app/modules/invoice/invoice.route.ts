import { UserRole } from "@prisma/client";
import express from "express";
import auth from "../../middlewares/auth";
import validateRequest from "../../middlewares/validateRequest";
import { InvoiceControllers } from "./invoice.controller";
import {
  cancelInvoiceSchema,
  createInvoiceSchema,
  getAllInvoicesSchema,
  invoiceIdParamSchema,
  updateInvoiceSchema,
} from "./invoice.validation";

const router = express.Router();

// Create an invoice for a shipment (draft, or issued with issue: true)
router.post(
  "/",
  auth(
    UserRole.OWNER,
    UserRole.ADMIN,
    UserRole.BRANCH_STAFF,
    UserRole.ACCOUNTANT,
  ),
  validateRequest(createInvoiceSchema),
  InvoiceControllers.createInvoice,
);

// Get all invoices with pagination, search, filters and totals
router.get(
  "/",
  auth(
    UserRole.OWNER,
    UserRole.ADMIN,
    UserRole.BRANCH_STAFF,
    UserRole.ACCOUNTANT,
  ),
  validateRequest(getAllInvoicesSchema),
  InvoiceControllers.getAllInvoices,
);

// Get invoice details by ID (items and payments)
router.get(
  "/:id",
  auth(
    UserRole.OWNER,
    UserRole.ADMIN,
    UserRole.BRANCH_STAFF,
    UserRole.ACCOUNTANT,
  ),
  validateRequest(invoiceIdParamSchema),
  InvoiceControllers.getInvoiceById,
);

// Edit a draft invoice
router.patch(
  "/:id",
  auth(
    UserRole.OWNER,
    UserRole.ADMIN,
    UserRole.BRANCH_STAFF,
    UserRole.ACCOUNTANT,
  ),
  validateRequest(updateInvoiceSchema),
  InvoiceControllers.updateInvoice,
);

// Issue a draft invoice
router.patch(
  "/:id/issue",
  auth(
    UserRole.OWNER,
    UserRole.ADMIN,
    UserRole.BRANCH_STAFF,
    UserRole.ACCOUNTANT,
  ),
  validateRequest(invoiceIdParamSchema),
  InvoiceControllers.issueInvoice,
);

// Cancel an invoice that has no payments
router.patch(
  "/:id/cancel",
  auth(UserRole.OWNER, UserRole.ADMIN),
  validateRequest(cancelInvoiceSchema),
  InvoiceControllers.cancelInvoice,
);

// Delete a draft invoice
router.delete(
  "/:id",
  auth(UserRole.OWNER, UserRole.ADMIN),
  validateRequest(invoiceIdParamSchema),
  InvoiceControllers.deleteInvoice,
);

export const InvoiceRoutes = router;
