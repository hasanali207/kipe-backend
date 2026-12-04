import { Request, Response } from "express";
import httpStatus from "http-status";
import { getParam } from "../../../helpers/getParams";
import catchAsync from "../../../shared/catchAsync";
import pick from "../../../shared/pick";
import sendResponse from "../../../shared/sendResponse";
import { TRANSFER_FILTERABLE_FIELDS, TransferMessages } from "./shipmentTransfer.constant";
import { ShipmentTransferServices } from "./shipmentTransfer.services";
import { NotificationServices } from "../notification/notification.services";

const actorOf = (req: Request) => ({ id: req.user.id, role: req.user.role });

// ===============================
// DISPATCH (create transfer)
// ===============================

const createTransfer = catchAsync(async (req: Request, res: Response) => {
  const result = await ShipmentTransferServices.createTransfer(req.body, actorOf(req));

  NotificationServices.notifyShipmentStatus(result.shipmentId);

  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: TransferMessages.CREATED,
    data: result,
  });
});

// ===============================
// GET ALL TRANSFERS
// ===============================

const getAllTransfers = catchAsync(async (req: Request, res: Response) => {
  const params = pick(req.query, [...TRANSFER_FILTERABLE_FIELDS]);
  const options = pick(req.query, ["page", "limit", "sortBy", "sortOrder"]);

  const result = await ShipmentTransferServices.getAllTransfers(params, options, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: TransferMessages.RETRIEVED_ALL,
    meta: result.meta,
    data: result.data,
  });
});

// ===============================
// GET TRANSFER BY ID
// ===============================

const getTransferById = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await ShipmentTransferServices.getTransferById(id, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: TransferMessages.RETRIEVED,
    data: result,
  });
});

// ===============================
// UPDATE TRANSFER
// ===============================

const updateTransfer = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await ShipmentTransferServices.updateTransfer(id, req.body, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: TransferMessages.UPDATED,
    data: result,
  });
});

// ===============================
// RECEIVE TRANSFER
// ===============================

const receiveTransfer = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await ShipmentTransferServices.receiveTransfer(id, req.body, actorOf(req));

  NotificationServices.notifyShipmentStatus(result.shipmentId);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: TransferMessages.RECEIVED,
    data: result,
  });
});

// ===============================
// CANCEL TRANSFER
// ===============================

const cancelTransfer = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await ShipmentTransferServices.cancelTransfer(id, req.body, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: TransferMessages.CANCELLED,
    data: result,
  });
});

// ===============================
// DELETE TRANSFER
// ===============================

const deleteTransfer = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await ShipmentTransferServices.deleteTransfer(id, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: TransferMessages.DELETED,
    data: result,
  });
});

export const ShipmentTransferControllers = {
  createTransfer,
  getAllTransfers,
  getTransferById,
  updateTransfer,
  receiveTransfer,
  cancelTransfer,
  deleteTransfer,
};
