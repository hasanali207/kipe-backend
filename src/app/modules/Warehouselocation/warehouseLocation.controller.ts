import { Request, Response } from "express";
import httpStatus from "http-status";
import { getParam } from "../../../helpers/getParams";
import catchAsync from "../../../shared/catchAsync";
import pick from "../../../shared/pick";
import sendResponse from "../../../shared/sendResponse";
import {
  WAREHOUSE_LOCATION_FILTERABLE_FIELDS,
  WarehouseLocationMessages,
} from "./warehouseLocation.constant";
import { WarehouseLocationServices } from "./warehouseLocation.services";

// ===============================
// CREATE WAREHOUSE LOCATION
// ===============================

const createWarehouseLocation = catchAsync(
  async (req: Request, res: Response) => {
    const result = await WarehouseLocationServices.createWarehouseLocation(
      req.body,
      { id: req.user.id, role: req.user.role },
    );

    sendResponse(res, {
      statusCode: httpStatus.CREATED,
      success: true,
      message: WarehouseLocationMessages.CREATED,
      data: result,
    });
  },
);

// ===============================
// GET ALL WAREHOUSE LOCATIONS
// ===============================

const getAllWarehouseLocations = catchAsync(
  async (req: Request, res: Response) => {
    const params = pick(req.query, [...WAREHOUSE_LOCATION_FILTERABLE_FIELDS]);
    const options = pick(req.query, ["page", "limit", "sortBy", "sortOrder"]);

    const result = await WarehouseLocationServices.getAllWarehouseLocations(
      params,
      options,
    );

    sendResponse(res, {
      statusCode: httpStatus.OK,
      success: true,
      message: WarehouseLocationMessages.RETRIEVED_ALL,
      meta: result.meta,
      data: result.data,
    });
  },
);

// ===============================
// GET WAREHOUSE LOCATION BY ID
// ===============================

const getWarehouseLocationById = catchAsync(
  async (req: Request, res: Response) => {
    const id = getParam(req.params.id);
    const result = await WarehouseLocationServices.getWarehouseLocationById(id);

    sendResponse(res, {
      statusCode: httpStatus.OK,
      success: true,
      message: WarehouseLocationMessages.RETRIEVED,
      data: result,
    });
  },
);

// ===============================
// UPDATE WAREHOUSE LOCATION
// ===============================

const updateWarehouseLocation = catchAsync(
  async (req: Request, res: Response) => {
    const id = getParam(req.params.id);
    const result = await WarehouseLocationServices.updateWarehouseLocation(
      id,
      req.body,
      { id: req.user.id, role: req.user.role },
    );

    sendResponse(res, {
      statusCode: httpStatus.OK,
      success: true,
      message: WarehouseLocationMessages.UPDATED,
      data: result,
    });
  },
);

// ===============================
// DELETE WAREHOUSE LOCATION
// ===============================

const deleteWarehouseLocation = catchAsync(
  async (req: Request, res: Response) => {
    const id = getParam(req.params.id);
    const result = await WarehouseLocationServices.deleteWarehouseLocation(id, {
      id: req.user.id,
      role: req.user.role,
    });

    sendResponse(res, {
      statusCode: httpStatus.OK,
      success: true,
      message: WarehouseLocationMessages.DELETED,
      data: result,
    });
  },
);

export const WarehouseLocationControllers = {
  createWarehouseLocation,
  getAllWarehouseLocations,
  getWarehouseLocationById,
  updateWarehouseLocation,
  deleteWarehouseLocation,
};
