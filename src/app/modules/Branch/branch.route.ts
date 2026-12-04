import { UserRole } from "@prisma/client";
import express from "express";
import auth from "../../middlewares/auth";
import validateRequest from "../../middlewares/validateRequest";
import { BranchControllers } from "./branch.controller";
import {
  branchIdParamSchema,
  createBranchSchema,
  getAllBranchesSchema,
  updateBranchSchema,
} from "./branch.validation";

const router = express.Router();

// Create branch / hub / warehouse
router.post(
  "/",
  auth(
    UserRole.OWNER,
    UserRole.ADMIN,
    UserRole.BRANCH_STAFF,
    UserRole.DELIVERY_STAFF,
  ),
  validateRequest(createBranchSchema),
  BranchControllers.createBranch,
);

// Get all branches with pagination, search and filters
router.get(
  "/",
  auth(
    UserRole.OWNER,
    UserRole.ADMIN,
    UserRole.BRANCH_STAFF,
    UserRole.DELIVERY_STAFF,
    UserRole.ACCOUNTANT,
  ),
  validateRequest(getAllBranchesSchema),
  BranchControllers.getAllBranches,
);

// Get branch details by ID
router.get(
  "/:id",
  auth(
    UserRole.OWNER,
    UserRole.ADMIN,
    UserRole.BRANCH_STAFF,
    UserRole.DELIVERY_STAFF,
    UserRole.ACCOUNTANT,
  ),
  validateRequest(branchIdParamSchema),
  BranchControllers.getBranchById,
);

// Update branch
router.patch(
  "/:id",
  auth(UserRole.OWNER, UserRole.ADMIN),
  validateRequest(updateBranchSchema),
  BranchControllers.updateBranch,
);

// Delete branch (blocked if the branch is already in use)
router.delete(
  "/:id",
  auth(UserRole.OWNER, UserRole.ADMIN),
  validateRequest(branchIdParamSchema),
  BranchControllers.deleteBranch,
);

export const BranchRoutes = router;
