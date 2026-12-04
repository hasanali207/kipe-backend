import { Request, Response } from "express";
import httpStatus from "http-status";
import { getParam } from "../../../helpers/getParams";
import catchAsync from "../../../shared/catchAsync";
import pick from "../../../shared/pick";
import sendResponse from "../../../shared/sendResponse";
import { INVOICE_FILTERABLE_FIELDS, InvoiceMessages } from "./invoice.constant";
import { InvoiceServices } from "./invoice.services";

const actorOf = (req: Request) => ({ id: req.user.id, role: req.user.role });

const createInvoice = catchAsync(async (req: Request, res: Response) => {
  const result = await InvoiceServices.createInvoice(req.body, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: InvoiceMessages.CREATED,
    data: result,
  });
});

const getAllInvoices = catchAsync(async (req: Request, res: Response) => {
  const params = pick(req.query, [...INVOICE_FILTERABLE_FIELDS]);
  const options = pick(req.query, ["page", "limit", "sortBy", "sortOrder"]);

  const result = await InvoiceServices.getAllInvoices(params, options, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: InvoiceMessages.RETRIEVED_ALL,
    meta: { ...result.meta, totals: result.totals } as any,
    data: result.data,
  });
});

const getInvoiceById = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await InvoiceServices.getInvoiceById(id, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: InvoiceMessages.RETRIEVED,
    data: result,
  });
});

const updateInvoice = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await InvoiceServices.updateInvoice(id, req.body, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: InvoiceMessages.UPDATED,
    data: result,
  });
});

const issueInvoice = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await InvoiceServices.issueInvoice(id, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: InvoiceMessages.ISSUED,
    data: result,
  });
});

const cancelInvoice = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await InvoiceServices.cancelInvoice(id, req.body, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: InvoiceMessages.CANCELLED,
    data: result,
  });
});

const deleteInvoice = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await InvoiceServices.deleteInvoice(id, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: InvoiceMessages.DELETED,
    data: result,
  });
});

export const InvoiceControllers = {
  createInvoice,
  getAllInvoices,
  getInvoiceById,
  updateInvoice,
  issueInvoice,
  cancelInvoice,
  deleteInvoice,
};
