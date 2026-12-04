import { Request, Response } from "express";
import httpStatus from "http-status";
import { getParam } from "../../../helpers/getParams";
import catchAsync from "../../../shared/catchAsync";
import pick from "../../../shared/pick";
import sendResponse from "../../../shared/sendResponse";
import {
  SHIPMENT_EVENT_FILTERABLE_FIELDS,
  ShipmentEventMessages,
} from "./shipmentEvent.constant";
import { ShipmentEventServices } from "./shipmentEvent.services";
import { NotificationServices } from "../notification/notification.services";

const actorOf = (req: Request) => ({ id: req.user.id, role: req.user.role });

// ===============================
// ADD NOTE EVENT
// ===============================

const createShipmentEvent = catchAsync(async (req: Request, res: Response) => {
  const result = await ShipmentEventServices.createShipmentEvent(req.body, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: ShipmentEventMessages.CREATED,
    data: result,
  });
});

// ===============================
// GET ALL EVENTS
// ===============================

const getAllShipmentEvents = catchAsync(async (req: Request, res: Response) => {
  const params = pick(req.query, [...SHIPMENT_EVENT_FILTERABLE_FIELDS]);
  const options = pick(req.query, ["page", "limit", "sortBy", "sortOrder"]);

  const result = await ShipmentEventServices.getAllShipmentEvents(params, options, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: ShipmentEventMessages.RETRIEVED_ALL,
    meta: result.meta,
    data: result.data,
  });
});

// ===============================
// GET EVENT BY ID
// ===============================

const getShipmentEventById = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await ShipmentEventServices.getShipmentEventById(id, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: ShipmentEventMessages.RETRIEVED,
    data: result,
  });
});

// ===============================
// UPDATE EVENT
// ===============================

const updateShipmentEvent = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await ShipmentEventServices.updateShipmentEvent(id, req.body, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: ShipmentEventMessages.UPDATED,
    data: result,
  });
});

// ===============================
// SCAN
// ===============================

const scanShipment = catchAsync(async (req: Request, res: Response) => {
  const result = await ShipmentEventServices.scanShipment(req.body, actorOf(req));

  NotificationServices.notifyShipmentStatus(result.shipment.id);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: ShipmentEventMessages.SCANNED,
    data: result,
  });
});

// ===============================
// BULK SCAN
// ===============================

const bulkScan = catchAsync(async (req: Request, res: Response) => {
  const result = await ShipmentEventServices.bulkScan(req.body, actorOf(req));

  for (const item of result.results) {
    if (item.success && item.shipmentId) NotificationServices.notifyShipmentStatus(item.shipmentId);
  }

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: ShipmentEventMessages.BULK_SCANNED,
    data: result,
  });
});

export const ShipmentEventControllers = {
  createShipmentEvent,
  getAllShipmentEvents,
  getShipmentEventById,
  updateShipmentEvent,
  scanShipment,
  bulkScan,
};
