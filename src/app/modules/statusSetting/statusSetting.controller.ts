import { Request, Response } from "express";
import httpStatus from "http-status";
import { getParam } from "../../../helpers/getParams";
import catchAsync from "../../../shared/catchAsync";
import pick from "../../../shared/pick";
import sendResponse from "../../../shared/sendResponse";
import {
  STATUS_SETTING_FILTERABLE_FIELDS,
  StatusSettingMessages,
} from "./statusSetting.constant";
import { StatusSettingServices } from "./statusSetting.services";

// ===============================
// GET ALL STATUS SETTINGS
// ===============================

const getAllStatusSettings = catchAsync(async (req: Request, res: Response) => {
  const params = pick(req.query, [...STATUS_SETTING_FILTERABLE_FIELDS]);

  const result = await StatusSettingServices.getAllStatusSettings(params);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: StatusSettingMessages.RETRIEVED_ALL,
    data: result,
  });
});

// ===============================
// GET PUBLIC STATUS FLOW
// ===============================

const getPublicStatusFlow = catchAsync(async (_req: Request, res: Response) => {
  const result = await StatusSettingServices.getPublicStatusFlow();

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: StatusSettingMessages.PUBLIC_RETRIEVED,
    data: result,
  });
});

// ===============================
// GET STATUS SETTING BY ID
// ===============================

const getStatusSettingById = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await StatusSettingServices.getStatusSettingById(id);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: StatusSettingMessages.RETRIEVED,
    data: result,
  });
});

// ===============================
// UPDATE STATUS SETTING
// ===============================

const updateStatusSetting = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await StatusSettingServices.updateStatusSetting(id, req.body, {
    id: req.user.id,
    role: req.user.role,
  });

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: StatusSettingMessages.UPDATED,
    data: result,
  });
});

// ===============================
// RESET STATUS SETTING
// ===============================

const resetStatusSetting = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await StatusSettingServices.resetStatusSetting(id, {
    id: req.user.id,
    role: req.user.role,
  });

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: StatusSettingMessages.RESET,
    data: result,
  });
});

export const StatusSettingControllers = {
  getAllStatusSettings,
  getPublicStatusFlow,
  getStatusSettingById,
  updateStatusSetting,
  resetStatusSetting,
};
