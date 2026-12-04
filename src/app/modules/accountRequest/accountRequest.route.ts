import { UserRole } from "@prisma/client";
import express from "express";
import auth from "../../middlewares/auth";
import validateRequest from "../../middlewares/validateRequest";
import { AccountRequestControllers } from "./accountRequest.controller";
import {
  accountRequestIdSchema,
  approveAccountRequestSchema,
  createAccountRequestSchema,
  listAccountRequestsSchema,
  rejectAccountRequestSchema,
} from "./accountRequest.validation";

const router = express.Router();

// Public: "Open a business account" form on the website.
// Tip: add a rate limiter here too (e.g. express-rate-limit, 5 per hour per IP).
router.post("/", validateRequest(createAccountRequestSchema), AccountRequestControllers.create);

// Staff review: owner and admin
router.get(
  "/",
  auth(UserRole.OWNER, UserRole.ADMIN),
  validateRequest(listAccountRequestsSchema),
  AccountRequestControllers.getAll,
);

router.get(
  "/:id",
  auth(UserRole.OWNER, UserRole.ADMIN),
  validateRequest(accountRequestIdSchema),
  AccountRequestControllers.getById,
);

router.post(
  "/:id/approve",
  auth(UserRole.OWNER, UserRole.ADMIN),
  validateRequest(approveAccountRequestSchema),
  AccountRequestControllers.approve,
);

router.post(
  "/:id/reject",
  auth(UserRole.OWNER, UserRole.ADMIN),
  validateRequest(rejectAccountRequestSchema),
  AccountRequestControllers.reject,
);

export const AccountRequestRoutes = router;
