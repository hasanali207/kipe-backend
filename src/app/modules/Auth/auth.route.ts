import { UserRole } from "@prisma/client";
import express from "express";
import auth from "../../middlewares/auth";
import { AuthController } from "./auth.controller";

// Tip: put a rate limiter (e.g. express-rate-limit, 5-10 requests / 15 min per IP)
// on /login, /forgot-password, /reset-password and /customer-signup.

const router = express.Router();

// ===============================
// AUTH
// ===============================

router.post("/login", AuthController.loginUser);

router.post("/refresh-token", AuthController.refreshToken);

router.post("/logout", AuthController.logout);

// ===============================
// PASSWORD
// ===============================

router.patch("/change-password", auth(), AuthController.changePassword);

// public: email a reset link
router.post("/forgot-password", AuthController.forgotPassword);

// public: set a new password from an emailed link (reset or customer invite)
router.post("/reset-password", AuthController.resetPassword);

// ===============================
// CUSTOMER PORTAL
// ===============================

// public (website /register): existing customer asks for access with their email
router.post("/customer-signup", AuthController.customerSignup);

// staff: send a customer the portal invite  body: { customerId }
router.post(
  "/invite-customer",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF),
  AuthController.inviteCustomer,
);

// ===============================
// DEVICES / SESSIONS
// ===============================

router.get("/my-devices", auth(), AuthController.getMyDevices);

router.delete("/remove-device/:id", auth(), AuthController.removeDevice);

router.post("/logout-all-devices", auth(), AuthController.logoutFromAllDevices);

export const AuthRoutes = router;
