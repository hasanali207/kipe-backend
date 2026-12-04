import { Request, Response } from "express";
import httpStatus from "http-status";
import { getParam } from "../../../helpers/getParams";
import catchAsync from "../../../shared/catchAsync";
import pick from "../../../shared/pick";
import sendResponse from "../../../shared/sendResponse";
import { NOTIFICATION_FILTERABLE_FIELDS, NotificationMessages } from "./notification.constant";
import { NotificationServices } from "./notification.services";

const actorOf = (req: Request) => ({ id: req.user.id, role: req.user.role });

const getAllNotifications = catchAsync(async (req: Request, res: Response) => {
  const params = pick(req.query, [...NOTIFICATION_FILTERABLE_FIELDS]);
  const options = pick(req.query, ["page", "limit", "sortBy", "sortOrder"]);

  const result = await NotificationServices.getAllNotifications(params, options, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: NotificationMessages.RETRIEVED_ALL,
    meta: { ...result.meta, counts: result.counts } as any,
    data: result.data,
  });
});

const getNotificationById = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await NotificationServices.getNotificationById(id, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: NotificationMessages.RETRIEVED,
    data: result,
  });
});

const sendNotification = catchAsync(async (req: Request, res: Response) => {
  const result = await NotificationServices.sendNotification(req.body, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: NotificationMessages.SENT,
    data: result,
  });
});

const retryNotification = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await NotificationServices.retryNotification(id, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: NotificationMessages.RETRIED,
    data: result,
  });
});

export const NotificationControllers = {
  getAllNotifications,
  getNotificationById,
  sendNotification,
  retryNotification,
};
