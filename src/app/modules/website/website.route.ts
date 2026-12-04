import { UserRole } from "@prisma/client";
import express, { NextFunction, Request, Response } from "express";
import multer from "multer";
import httpStatus from "http-status";
import auth from "../../middlewares/auth";
import validateRequest from "../../middlewares/validateRequest";
import ApiError from "../../errors/ApiErrors";
import { MEDIA_MAX_BYTES } from "./website.constant";
import { WebsiteControllers } from "./website.controller";
import {
  mediaIdSchema,
  publicWebsiteSchema,
  resetSectionSchema,
  updateSettingsSchema,
  upsertSectionSchema,
} from "./website.validation";

const router = express.Router();
const EDITORS = [UserRole.OWNER, UserRole.ADMIN];

// one image at a time, kept in memory until checked
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MEDIA_MAX_BYTES, files: 1 } });

const singleImage = (req: Request, res: Response, next: NextFunction) =>
  upload.single("file")(req, res, (error: unknown) => {
    if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
      return next(new ApiError(httpStatus.BAD_REQUEST, "Image must be 5 MB or smaller"));
    }
    return next(error);
  });

// ---------- public: the website reads this ----------
router.get("/", validateRequest(publicWebsiteSchema), WebsiteControllers.getPublic);

// ---------- dashboard: owner and admin ----------
router.get("/admin", auth(...EDITORS), WebsiteControllers.getAdmin);

router.patch("/settings", auth(...EDITORS), validateRequest(updateSettingsSchema), WebsiteControllers.updateSettings);

router.put("/sections/:key", auth(...EDITORS), validateRequest(upsertSectionSchema), WebsiteControllers.upsertSection);
router.delete("/sections/:key", auth(...EDITORS), validateRequest(resetSectionSchema), WebsiteControllers.resetSection);

router.get("/media", auth(...EDITORS), WebsiteControllers.listMedia);
router.post("/media", auth(...EDITORS), singleImage, WebsiteControllers.uploadMedia);
router.delete("/media/:id", auth(...EDITORS), validateRequest(mediaIdSchema), WebsiteControllers.deleteMedia);

export const WebsiteRoutes = router;
