import { Request, Response } from "express";
import httpStatus from "http-status";
import { getParam } from "../../../helpers/getParams";
import catchAsync from "../../../shared/catchAsync";
import pick from "../../../shared/pick";
import sendResponse from "../../../shared/sendResponse";
import { PAYMENT_FILTERABLE_FIELDS, PaymentMessages } from "./payment.constant";
import { PaymentServices } from "./payment.services";

const actorOf = (req: Request) => ({ id: req.user.id, role: req.user.role });

const createPayment = catchAsync(async (req: Request, res: Response) => {
  const result = await PaymentServices.createPayment(req.body, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: PaymentMessages.CREATED,
    data: result,
  });
});

const getAllPayments = catchAsync(async (req: Request, res: Response) => {
  const params = pick(req.query, [...PAYMENT_FILTERABLE_FIELDS]);
  const options = pick(req.query, ["page", "limit", "sortBy", "sortOrder"]);

  const result = await PaymentServices.getAllPayments(params, options, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: PaymentMessages.RETRIEVED_ALL,
    meta: { ...result.meta, totalReceived: result.totalReceived } as any,
    data: result.data,
  });
});

const getPaymentById = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await PaymentServices.getPaymentById(id, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: PaymentMessages.RETRIEVED,
    data: result,
  });
});

const updatePayment = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await PaymentServices.updatePayment(id, req.body, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: PaymentMessages.UPDATED,
    data: result,
  });
});

const reversePayment = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await PaymentServices.reversePayment(id, req.body, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: PaymentMessages.REVERSED,
    data: result,
  });
});

export const PaymentControllers = {
  createPayment,
  getAllPayments,
  getPaymentById,
  updatePayment,
  reversePayment,
};
