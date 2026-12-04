import { Request, Response } from "express";
import httpStatus from "http-status";
import { getParam } from "../../../helpers/getParams";
import catchAsync from "../../../shared/catchAsync";
import sendResponse from "../../../shared/sendResponse";
import { PublicTrackingMessages } from "./publicTracking.constant";
import { recordTrackingMiss } from "./publicTracking.rateLimit";
import { PublicTrackingServices } from "./publicTracking.services";

// ===============================
// TRACKING PAGE SETTINGS (branding + status flow)
// ===============================

const getTrackingConfig = catchAsync(async (_req: Request, res: Response) => {
  const result = await PublicTrackingServices.getTrackingConfig();

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: PublicTrackingMessages.CONFIG,
    data: result,
  });
});

// ===============================
// TRACK A SHIPMENT
// ===============================

const trackShipment = catchAsync(async (req: Request, res: Response) => {
  const number = getParam(req.params.number);

  try {
    const result = await PublicTrackingServices.trackShipment(number);

    sendResponse(res, {
      statusCode: httpStatus.OK,
      success: true,
      message: PublicTrackingMessages.RETRIEVED,
      data: result,
    });
  } catch (error: any) {
    // searches that find nothing count against the visitor (see the rate limiter)
    if (error?.statusCode === httpStatus.NOT_FOUND) recordTrackingMiss(req);

    throw error;
  }
});

export const PublicTrackingControllers = {
  getTrackingConfig,
  trackShipment,
};
