import { Request, Response } from "express";
import httpStatus from "http-status";
import catchAsync from "../../../shared/catchAsync";
import sendResponse from "../../../shared/sendResponse";
import { WebsiteMessages } from "./website.constant";
import { WebsiteServices } from "./website.service";

const actorOf = (req: Request) => ({ id: req.user.id, role: req.user.role });

const getPublic = catchAsync(async (req: Request, res: Response) => {
  const result = await WebsiteServices.getPublic(req.query.locale as string | undefined);

  // browsers / CDNs may keep it for a minute; the website also caches it (see lib/website.ts)
  res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");

  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: WebsiteMessages.PUBLIC, data: result });
});

const getAdmin = catchAsync(async (_req: Request, res: Response) => {
  const result = await WebsiteServices.getAdmin();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: WebsiteMessages.ADMIN, data: result });
});

const updateSettings = catchAsync(async (req: Request, res: Response) => {
  const result = await WebsiteServices.updateSettings(req.body ?? {}, actorOf(req));
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: WebsiteMessages.SETTINGS_SAVED, data: result });
});

const upsertSection = catchAsync(async (req: Request, res: Response) => {
  const result = await WebsiteServices.upsertSection(
    String(req.params.key),
    req.query.locale as string | undefined,
    req.body ?? {},
    actorOf(req),
  );
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: WebsiteMessages.SECTION_SAVED, data: result });
});

const resetSection = catchAsync(async (req: Request, res: Response) => {
  await WebsiteServices.resetSection(String(req.params.key), req.query.locale as string | undefined, actorOf(req));
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: WebsiteMessages.SECTION_RESET, data: null });
});

const uploadMedia = catchAsync(async (req: Request, res: Response) => {
  // with app.set("trust proxy", 1) this is the public https://api... address
  const baseUrl = `${req.protocol}://${req.get("host")}`;
  const result = await WebsiteServices.uploadMedia(
    (req as Request & { file?: { buffer: Buffer; originalname: string; size: number } }).file,
    req.body?.alt,
    baseUrl,
    actorOf(req),
  );
  sendResponse(res, { statusCode: httpStatus.CREATED, success: true, message: WebsiteMessages.MEDIA_UPLOADED, data: result });
});

const listMedia = catchAsync(async (_req: Request, res: Response) => {
  const result = await WebsiteServices.listMedia();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: WebsiteMessages.MEDIA_LIST, data: result });
});

const deleteMedia = catchAsync(async (req: Request, res: Response) => {
  await WebsiteServices.deleteMedia(String(req.params.id), actorOf(req));
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: WebsiteMessages.MEDIA_DELETED, data: null });
});

export const WebsiteControllers = {
  getPublic,
  getAdmin,
  updateSettings,
  upsertSection,
  resetSection,
  uploadMedia,
  listMedia,
  deleteMedia,
};
