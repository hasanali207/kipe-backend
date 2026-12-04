import express from "express";
import auth from "../../middlewares/auth";
import { ALL_ROLES, MANAGERS } from "../rbac/roles";
import { userController } from "./user.controller";

const router = express.Router();

// role groups live in modules/rbac/roles.ts
const EVERYONE = ALL_ROLES;

// Own profile: every role. (Declared before "/:id" so "profile" is never read as an id.)
router.get("/profile/me", auth(...EVERYONE), userController.getMyProfile);
router.patch("/profile/me", auth(...EVERYONE), userController.updateMyProfile);
router.patch(
  "/me/password",
  auth(...EVERYONE),
  userController.changeMyPassword,
);

// Staff accounts: owner and admin (only an owner can manage owners).
// Customer logins are created with POST /auth/invite-customer, not here.
router.get("/", auth(...MANAGERS), userController.getAllUsers);
router.post("/", auth(...MANAGERS), userController.create);

router.get("/:id", auth(...MANAGERS), userController.getById);
router.patch("/:id", auth(...MANAGERS), userController.update);
router.patch("/:id/status", auth(...MANAGERS), userController.setActive);

export const userRoutes = router;
