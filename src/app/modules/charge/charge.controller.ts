import { Request, Response } from "express";
import httpStatus from "http-status";
import { getParam } from "../../../helpers/getParams";
import catchAsync from "../../../shared/catchAsync";
import pick from "../../../shared/pick";
import sendResponse from "../../../shared/sendResponse";
import { CHARGE_FILTERABLE_FIELDS, ChargeMessages } from "./charge.constant";
import { ChargeServices } from "./charge.services";

const actorOf = (req: Request) => ({ id: req.user.id, role: req.user.role });

const createCharge = catchAsync(async (req: Request, res: Response) => {
  const result = await ChargeServices.createCharge(req.body, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: ChargeMessages.CREATED,
    data: result,
  });
});

const getAllCharges = catchAsync(async (req: Request, res: Response) => {
  const params = pick(req.query, [...CHARGE_FILTERABLE_FIELDS]);
  const options = pick(req.query, ["page", "limit", "sortBy", "sortOrder"]);

  const result = await ChargeServices.getAllCharges(params, options, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: ChargeMessages.RETRIEVED_ALL,
    meta: { ...result.meta, totalAmount: result.totalAmount } as any,
    data: result.data,
  });
});

const getChargeById = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await ChargeServices.getChargeById(id, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: ChargeMessages.RETRIEVED,
    data: result,
  });
});

const updateCharge = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await ChargeServices.updateCharge(id, req.body, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: ChargeMessages.UPDATED,
    data: result,
  });
});

const deleteCharge = catchAsync(async (req: Request, res: Response) => {
  const id = getParam(req.params.id);
  const result = await ChargeServices.deleteCharge(id, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: ChargeMessages.DELETED,
    data: result,
  });
});

const applyServicePricing = catchAsync(async (req: Request, res: Response) => {
  const result = await ChargeServices.applyServicePricing(req.body, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: ChargeMessages.PRICING_APPLIED,
    data: result,
  });
});

export const ChargeControllers = {
  createCharge,
  getAllCharges,
  getChargeById,
  updateCharge,
  deleteCharge,
  applyServicePricing,
};
