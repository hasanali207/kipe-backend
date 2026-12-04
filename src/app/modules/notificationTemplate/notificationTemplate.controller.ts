import { Request, Response } from "express";
import httpStatus from "http-status";
import { getParam } from "../../../helpers/getParams";
import catchAsync from "../../../shared/catchAsync";
import pick from "../../../shared/pick";
import sendResponse from "../../../shared/sendResponse";
import { TEMPLATE_FILTERABLE_FIELDS, TemplateMessages } from "./notificationTemplate.constant";
import { NotificationTemplateServices } from "./notificationTemplate.services";

const actorOf = (req: Request) => ({ id: req.user.id, role: req.user.role });

const createTemplate = catchAsync(async (req: Request, res: Response) => {
  const result = await NotificationTemplateServices.createTemplate(req.body, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: TemplateMessages.CREATED,
    data: result,
  });
});

const getAllTemplates = catchAsync(async (req: Request, res: Response) => {
  const params = pick(req.query, [...TEMPLATE_FILTERABLE_FIELDS]);
  const result = await NotificationTemplateServices.getAllTemplates(params);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: TemplateMessages.RETRIEVED_ALL,
    data: result,
  });
});

const getPlaceholders = catchAsync(async (_req: Request, res: Response) => {
  const result = await NotificationTemplateServices.getPlaceholders();

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: TemplateMessages.PLACEHOLDERS,
    data: result,
  });
});

const getTemplateById = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await NotificationTemplateServices.getTemplateById(id);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: TemplateMessages.RETRIEVED,
    data: result,
  });
});

const updateTemplate = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await NotificationTemplateServices.updateTemplate(id, req.body, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: TemplateMessages.UPDATED,
    data: result,
  });
});

const deleteTemplate = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await NotificationTemplateServices.deleteTemplate(id, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: TemplateMessages.DELETED,
    data: result,
  });
});

const previewTemplate = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await NotificationTemplateServices.previewTemplate(id, req.body);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: TemplateMessages.PREVIEW,
    data: result,
  });
});

const testTemplate = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await NotificationTemplateServices.testTemplate(id, req.body, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: TemplateMessages.TEST_SENT,
    data: result,
  });
});

export const NotificationTemplateControllers = {
  createTemplate,
  getAllTemplates,
  getPlaceholders,
  getTemplateById,
  updateTemplate,
  deleteTemplate,
  previewTemplate,
  testTemplate,
};
