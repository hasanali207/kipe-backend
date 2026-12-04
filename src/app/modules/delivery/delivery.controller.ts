import { Request, Response } from "express";
import httpStatus from "http-status";
import { getParam } from "../../../helpers/getParams";
import catchAsync from "../../../shared/catchAsync";
import pick from "../../../shared/pick";
import sendResponse from "../../../shared/sendResponse";
import { DELIVERY_FILTERABLE_FIELDS, DeliveryMessages } from "./delivery.constant";
import { DeliveryServices } from "./delivery.services";
import { NotificationServices } from "../notification/notification.services";

const actorOf = (req: Request) => ({ id: req.user.id, role: req.user.role });

// ===============================
// ASSIGN DELIVERY
// ===============================

const createDelivery = catchAsync(async (req: Request, res: Response) => {
  const result = await DeliveryServices.createDelivery(req.body, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: DeliveryMessages.CREATED,
    data: result,
  });
});

// ===============================
// GET ALL DELIVERIES
// ===============================

const getAllDeliveries = catchAsync(async (req: Request, res: Response) => {
  const params = pick(req.query, [...DELIVERY_FILTERABLE_FIELDS]);
  const options = pick(req.query, ["page", "limit", "sortBy", "sortOrder"]);

  const result = await DeliveryServices.getAllDeliveries(params, options, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: DeliveryMessages.RETRIEVED_ALL,
    meta: result.meta,
    data: result.data,
  });
});

// ===============================
// SUMMARY
// ===============================

const getDeliverySummary = catchAsync(async (req: Request, res: Response) => {
  const result = await DeliveryServices.getDeliverySummary(actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: DeliveryMessages.SUMMARY,
    data: result,
  });
});

// ===============================
// DRIVERS
// ===============================

const getDrivers = catchAsync(async (req: Request, res: Response) => {
  const params = pick(req.query, ["searchTerm"]);
  const result = await DeliveryServices.getDrivers(params);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: DeliveryMessages.DRIVERS,
    data: result,
  });
});

// ===============================
// GET DELIVERY BY ID
// ===============================

const getDeliveryById = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await DeliveryServices.getDeliveryById(id, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: DeliveryMessages.RETRIEVED,
    data: result,
  });
});

// ===============================
// UPDATE DELIVERY
// ===============================

const updateDelivery = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await DeliveryServices.updateDelivery(id, req.body, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: DeliveryMessages.UPDATED,
    data: result,
  });
});

// ===============================
// START DELIVERY
// ===============================

const startDelivery = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await DeliveryServices.startDelivery(id, actorOf(req));

  NotificationServices.notifyShipmentStatus(result.shipmentId);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: DeliveryMessages.STARTED,
    data: result,
  });
});

// ===============================
// RECORD ATTEMPT
// ===============================

const recordAttempt = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await DeliveryServices.recordAttempt(id, req.body, actorOf(req));

  NotificationServices.notifyShipmentStatus(result.shipmentId);

  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: DeliveryMessages.ATTEMPT_RECORDED,
    data: result,
  });
});

// ===============================
// CANCEL DELIVERY
// ===============================

const cancelDelivery = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await DeliveryServices.cancelDelivery(id, req.body, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: DeliveryMessages.CANCELLED,
    data: result,
  });
});

// ===============================
// DELETE DELIVERY
// ===============================

const deleteDelivery = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await DeliveryServices.deleteDelivery(id, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: DeliveryMessages.DELETED,
    data: result,
  });
});

export const DeliveryControllers = {
  createDelivery,
  getAllDeliveries,
  getDeliverySummary,
  getDrivers,
  getDeliveryById,
  updateDelivery,
  startDelivery,
  recordAttempt,
  cancelDelivery,
  deleteDelivery,
};
