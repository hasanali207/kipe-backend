import { Request, Response } from "express";
import httpStatus from "http-status";
import { getParam } from "../../../helpers/getParams";
import catchAsync from "../../../shared/catchAsync";
import pick from "../../../shared/pick";
import sendResponse from "../../../shared/sendResponse";
import {
  SERVICE_TYPE_FILTERABLE_FIELDS,
  ServiceTypeMessages,
} from "./serviceType.constant";
import { ServiceTypeServices } from "./serviceType.services";

// ===============================
// CREATE SERVICE TYPE
// ===============================

const createServiceType = catchAsync(async (req: Request, res: Response) => {
  const result = await ServiceTypeServices.createServiceType(req.body, {
    id: req.user.id,
    role: req.user.role,
  });

  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: ServiceTypeMessages.CREATED,
    data: result,
  });
});

// ===============================
// GET ALL SERVICE TYPES
// ===============================

const getAllServiceTypes = catchAsync(async (req: Request, res: Response) => {
  const params = pick(req.query, [...SERVICE_TYPE_FILTERABLE_FIELDS]);
  const options = pick(req.query, ["page", "limit", "sortBy", "sortOrder"]);

  const result = await ServiceTypeServices.getAllServiceTypes(params, options);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: ServiceTypeMessages.RETRIEVED_ALL,
    meta: result.meta,
    data: result.data,
  });
});

// ===============================
// GET SERVICE TYPE BY ID
// ===============================

const getServiceTypeById = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await ServiceTypeServices.getServiceTypeById(id);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: ServiceTypeMessages.RETRIEVED,
    data: result,
  });
});

// ===============================
// UPDATE SERVICE TYPE
// ===============================

const updateServiceType = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await ServiceTypeServices.updateServiceType(id, req.body, {
    id: req.user.id,
    role: req.user.role,
  });

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: ServiceTypeMessages.UPDATED,
    data: result,
  });
});

// ===============================
// DELETE SERVICE TYPE
// ===============================

const deleteServiceType = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await ServiceTypeServices.deleteServiceType(id, {
    id: req.user.id,
    role: req.user.role,
  });

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: ServiceTypeMessages.DELETED,
    data: result,
  });
});

// ===============================
// CALCULATE CHARGE
// ===============================

const calculateCharge = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await ServiceTypeServices.calculateCharge(id, req.body);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: ServiceTypeMessages.CALCULATED,
    data: result,
  });
});

export const ServiceTypeControllers = {
  createServiceType,
  getAllServiceTypes,
  getServiceTypeById,
  updateServiceType,
  deleteServiceType,
  calculateCharge,
};
