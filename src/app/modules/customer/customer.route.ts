import { UserRole } from "@prisma/client";
import express from "express";
import auth from "../../middlewares/auth";
import validateRequest from "../../middlewares/validateRequest";
import { CustomerControllers } from "./customer.controller";
import {
  createCustomerSchema,
  customerIdParamSchema,
  customerShipmentsSchema,
  getAllCustomersSchema,
  updateCustomerSchema,
} from "./customer.validation";

const router = express.Router();

// Create customer (sender / receiver profile)
router.post(
  "/",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF),
  validateRequest(createCustomerSchema),
  CustomerControllers.createCustomer,
);

// Get all customers with pagination, search and filters
router.get(
  "/",
  auth(
    UserRole.OWNER,
    UserRole.ADMIN,
    UserRole.BRANCH_STAFF,
    UserRole.ACCOUNTANT,
  ),
  validateRequest(getAllCustomersSchema),
  CustomerControllers.getAllCustomers,
);

// Get customer shipment history (sent + received)
router.get(
  "/:id/shipments",
  auth(
    UserRole.OWNER,
    UserRole.ADMIN,
    UserRole.BRANCH_STAFF,
    UserRole.ACCOUNTANT,
  ),
  validateRequest(customerShipmentsSchema),
  CustomerControllers.getCustomerShipments,
);

// Get customer details by ID
router.get(
  "/:id",
  auth(
    UserRole.OWNER,
    UserRole.ADMIN,
    UserRole.BRANCH_STAFF,
    UserRole.ACCOUNTANT,
  ),
  validateRequest(customerIdParamSchema),
  CustomerControllers.getCustomerById,
);

// Update customer
router.patch(
  "/:id",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF),
  validateRequest(updateCustomerSchema),
  CustomerControllers.updateCustomer,
);

// Delete customer (blocked if the customer has shipments, invoices or a portal account)
router.delete(
  "/:id",
  auth(UserRole.OWNER, UserRole.ADMIN),
  validateRequest(customerIdParamSchema),
  CustomerControllers.deleteCustomer,
);

export const CustomerRoutes = router;
