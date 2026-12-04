import { UserRole } from "@prisma/client";
import express from "express";
import auth from "../../middlewares/auth";
import validateRequest from "../../middlewares/validateRequest";
import { PaymentControllers } from "./payment.controller";
import {
  createPaymentSchema,
  getAllPaymentsSchema,
  paymentIdParamSchema,
  reversePaymentSchema,
  updatePaymentSchema,
} from "./payment.validation";

const router = express.Router();

// Record a payment on an invoice
router.post(
  "/",
  auth(
    UserRole.OWNER,
    UserRole.ADMIN,
    UserRole.BRANCH_STAFF,
    UserRole.ACCOUNTANT,
  ),
  validateRequest(createPaymentSchema),
  PaymentControllers.createPayment,
);

// Get all payments with pagination, search, filters and the total received
router.get(
  "/",
  auth(
    UserRole.OWNER,
    UserRole.ADMIN,
    UserRole.BRANCH_STAFF,
    UserRole.ACCOUNTANT,
  ),
  validateRequest(getAllPaymentsSchema),
  PaymentControllers.getAllPayments,
);

// Get payment by ID
router.get(
  "/:id",
  auth(
    UserRole.OWNER,
    UserRole.ADMIN,
    UserRole.BRANCH_STAFF,
    UserRole.ACCOUNTANT,
  ),
  validateRequest(paymentIdParamSchema),
  PaymentControllers.getPaymentById,
);

// Correct the reference / notes (amount never changes)
router.patch(
  "/:id",
  auth(
    UserRole.OWNER,
    UserRole.ADMIN,
    UserRole.BRANCH_STAFF,
    UserRole.ACCOUNTANT,
  ),
  validateRequest(updatePaymentSchema),
  PaymentControllers.updatePayment,
);

// Reverse a payment recorded by mistake
router.patch(
  "/:id/reverse",
  auth(UserRole.OWNER, UserRole.ADMIN),
  validateRequest(reversePaymentSchema),
  PaymentControllers.reversePayment,
);

export const PaymentRoutes = router;
