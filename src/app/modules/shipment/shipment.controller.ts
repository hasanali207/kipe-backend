import { Request, Response } from "express";
import httpStatus from "http-status";
import { getParam } from "../../../helpers/getParams";
import catchAsync from "../../../shared/catchAsync";
import pick from "../../../shared/pick";
import sendResponse from "../../../shared/sendResponse";
import { SHIPMENT_FILTERABLE_FIELDS, ShipmentMessages } from "./shipment.constant";
import { ShipmentServices } from "./shipment.services";
import { NotificationServices } from "../notification/notification.services";

const actorOf = (req: Request) => ({ id: req.user.id, role: req.user.role });

// ===============================
// CREATE SHIPMENT
// ===============================

const createShipment = catchAsync(async (req: Request, res: Response) => {
  const result = await ShipmentServices.createShipment(req.body, actorOf(req));

  // customers are told about a booked shipment (drafts are not)
  if (result.recordStatus === "BOOKED") NotificationServices.notifyShipmentStatus(result.id);

  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: ShipmentMessages.CREATED,
    data: result,
  });
});

// ===============================
// GET ALL SHIPMENTS
// ===============================

const getAllShipments = catchAsync(async (req: Request, res: Response) => {
  const params = pick(req.query, [...SHIPMENT_FILTERABLE_FIELDS]);
  const options = pick(req.query, ["page", "limit", "sortBy", "sortOrder"]);

  const result = await ShipmentServices.getAllShipments(params, options, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: ShipmentMessages.RETRIEVED_ALL,
    meta: result.meta,
    data: result.data,
  });
});

// ===============================
// GET SHIPMENT BY ID
// ===============================

const getShipmentById = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await ShipmentServices.getShipmentById(id, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: ShipmentMessages.RETRIEVED,
    data: result,
  });
});

// ===============================
// LOOKUP (tracking number / manual reference / package barcode)
// ===============================

const lookupShipment = catchAsync(async (req: Request, res: Response) => {
  const code = getParam(req.params.code);
  const result = await ShipmentServices.lookupShipment(code, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: ShipmentMessages.LOOKUP,
    data: result,
  });
});

// ===============================
// UPDATE SHIPMENT
// ===============================

const updateShipment = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await ShipmentServices.updateShipment(id, req.body, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: ShipmentMessages.UPDATED,
    data: result,
  });
});

// ===============================
// BOOK SHIPMENT (draft -> booked)
// ===============================

const bookShipment = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await ShipmentServices.bookShipment(id, actorOf(req));

  NotificationServices.notifyShipmentStatus(result.id);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: ShipmentMessages.BOOKED,
    data: result,
  });
});

// ===============================
// CONFIRM SHIPMENT (booked -> confirmed)
// ===============================

const confirmShipment = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await ShipmentServices.confirmShipment(id, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: ShipmentMessages.CONFIRMED,
    data: result,
  });
});

// ===============================
// CANCEL SHIPMENT
// ===============================

const cancelShipment = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await ShipmentServices.cancelShipment(id, req.body, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: ShipmentMessages.CANCELLED,
    data: result,
  });
});

// ===============================
// UPDATE SHIPMENT STATUS
// ===============================

const updateShipmentStatus = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await ShipmentServices.updateShipmentStatus(id, req.body, actorOf(req));

  NotificationServices.notifyShipmentStatus(result.shipment.id);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: ShipmentMessages.STATUS_UPDATED,
    data: result,
  });
});

// ===============================
// DELETE SHIPMENT (drafts only)
// ===============================

const deleteShipment = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await ShipmentServices.deleteShipment(id, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: ShipmentMessages.DELETED,
    data: result,
  });
});

export const ShipmentControllers = {
  createShipment,
  getAllShipments,
  getShipmentById,
  lookupShipment,
  updateShipment,
  bookShipment,
  confirmShipment,
  cancelShipment,
  updateShipmentStatus,
  deleteShipment,
};
