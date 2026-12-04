import { UserRole } from "@prisma/client";
import express from "express";
import auth from "../../middlewares/auth";
import validateRequest from "../../middlewares/validateRequest";
import { PackageControllers } from "./package.controller";
import {
  createPackageSchema,
  getAllPackagesSchema,
  movePackageSchema,
  packageExceptionSchema,
  packageIdParamSchema,
  packageLookupSchema,
  updatePackageSchema,
} from "./package.validation";

const router = express.Router();

// Add a package to a shipment (use `copies` for several identical ones)
router.post(
  "/",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF),
  validateRequest(createPackageSchema),
  PackageControllers.createPackages,
);

// Get all packages with pagination, search and filters
router.get(
  "/",
  auth(
    UserRole.OWNER,
    UserRole.ADMIN,
    UserRole.BRANCH_STAFF,
    UserRole.ACCOUNTANT,
  ),
  validateRequest(getAllPackagesSchema),
  PackageControllers.getAllPackages,
);

// Scan screen: find a package by its barcode
router.get(
  "/lookup/:code",
  auth(
    UserRole.OWNER,
    UserRole.ADMIN,
    UserRole.BRANCH_STAFF,
    UserRole.ACCOUNTANT,
  ),
  validateRequest(packageLookupSchema),
  PackageControllers.lookupPackage,
);

// Get package details by ID (shipment, location, exception history)
router.get(
  "/:id",
  auth(
    UserRole.OWNER,
    UserRole.ADMIN,
    UserRole.BRANCH_STAFF,
    UserRole.ACCOUNTANT,
  ),
  validateRequest(packageIdParamSchema),
  PackageControllers.getPackageById,
);

// Update package details
router.patch(
  "/:id",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF),
  validateRequest(updatePackageSchema),
  PackageControllers.updatePackage,
);

// Store the package in a warehouse location (null removes it)
router.patch(
  "/:id/location",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF),
  validateRequest(movePackageSchema),
  PackageControllers.movePackage,
);

// Report damaged / missing / repacked (NORMAL marks it resolved)
router.post(
  "/:id/exceptions",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF),
  validateRequest(packageExceptionSchema),
  PackageControllers.recordPackageException,
);

// Delete package
router.delete(
  "/:id",
  auth(UserRole.OWNER, UserRole.ADMIN, UserRole.BRANCH_STAFF),
  validateRequest(packageIdParamSchema),
  PackageControllers.deletePackage,
);

export const PackageRoutes = router;
