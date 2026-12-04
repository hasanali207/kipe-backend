import { Request, Response } from "express";
import httpStatus from "http-status";
import { getParam } from "../../../helpers/getParams";
import catchAsync from "../../../shared/catchAsync";
import pick from "../../../shared/pick";
import sendResponse from "../../../shared/sendResponse";
import { CUSTOMER_FILTERABLE_FIELDS, CustomerMessages } from "./customer.constant";
import { CustomerServices } from "./customer.services";

// ===============================
// CREATE CUSTOMER
// ===============================

const createCustomer = catchAsync(async (req: Request, res: Response) => {
  const result = await CustomerServices.createCustomer(req.body, {
    id: req.user.id,
    role: req.user.role,
  });

  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: CustomerMessages.CREATED,
    data: result,
  });
});

// ===============================
// GET ALL CUSTOMERS
// ===============================

const getAllCustomers = catchAsync(async (req: Request, res: Response) => {
  const params = pick(req.query, [...CUSTOMER_FILTERABLE_FIELDS]);
  const options = pick(req.query, ["page", "limit", "sortBy", "sortOrder"]);

  const result = await CustomerServices.getAllCustomers(params, options);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: CustomerMessages.RETRIEVED_ALL,
    meta: result.meta,
    data: result.data,
  });
});

// ===============================
// GET CUSTOMER BY ID
// ===============================

const getCustomerById = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await CustomerServices.getCustomerById(id);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: CustomerMessages.RETRIEVED,
    data: result,
  });
});

// ===============================
// GET CUSTOMER SHIPMENT HISTORY
// ===============================

const getCustomerShipments = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const options = pick(req.query, ["page", "limit"]);

  const result = await CustomerServices.getCustomerShipments(id, options);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: CustomerMessages.SHIPMENTS_RETRIEVED,
    meta: result.meta,
    data: result.data,
  });
});

// ===============================
// UPDATE CUSTOMER
// ===============================

const updateCustomer = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await CustomerServices.updateCustomer(id, req.body, {
    id: req.user.id,
    role: req.user.role,
  });

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: CustomerMessages.UPDATED,
    data: result,
  });
});

// ===============================
// DELETE CUSTOMER
// ===============================

const deleteCustomer = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await CustomerServices.deleteCustomer(id, {
    id: req.user.id,
    role: req.user.role,
  });

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: CustomerMessages.DELETED,
    data: result,
  });
});

export const CustomerControllers = {
  createCustomer,
  getAllCustomers,
  getCustomerById,
  getCustomerShipments,
  updateCustomer,
  deleteCustomer,
};
