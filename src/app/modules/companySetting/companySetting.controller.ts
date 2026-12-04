import { Request, Response } from "express";
import httpStatus from "http-status";
import catchAsync from "../../../shared/catchAsync";
import sendResponse from "../../../shared/sendResponse";
import { CompanySettingMessages } from "./companySetting.constant";
import { CompanySettingServices } from "./companySetting.services";

// ===============================
// GET COMPANY SETTING
// ===============================

const getCompanySetting = catchAsync(async (_req: Request, res: Response) => {
  const result = await CompanySettingServices.getCompanySetting();

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: CompanySettingMessages.RETRIEVED,
    data: result,
  });
});

// ===============================
// GET PUBLIC BRANDING (tracking page)
// ===============================

const getPublicCompanySetting = catchAsync(
  async (_req: Request, res: Response) => {
    const result = await CompanySettingServices.getPublicCompanySetting();

    sendResponse(res, {
      statusCode: httpStatus.OK,
      success: true,
      message: CompanySettingMessages.PUBLIC_RETRIEVED,
      data: result,
    });
  },
);

// ===============================
// UPDATE COMPANY SETTING
// ===============================

const updateCompanySetting = catchAsync(async (req: Request, res: Response) => {
  const result = await CompanySettingServices.updateCompanySetting(req.body, {
    id: req.user.id,
    role: req.user.role,
  });

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: CompanySettingMessages.UPDATED,
    data: result,
  });
});

export const CompanySettingControllers = {
  getCompanySetting,
  getPublicCompanySetting,
  updateCompanySetting,
};
