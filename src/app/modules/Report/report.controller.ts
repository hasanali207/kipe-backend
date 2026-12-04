import { Request, Response } from "express";
import httpStatus from "http-status";
import catchAsync from "../../../shared/catchAsync";
import pick from "../../../shared/pick";
import sendResponse from "../../../shared/sendResponse";
import { ReportMessages } from "./report.constant";
import { ReportServices } from "./report.services";

const actorOf = (req: Request) => ({ id: req.user.id, role: req.user.role });

const dashboard = catchAsync(async (req: Request, res: Response) => {
  const params = pick(req.query, ["from", "to"]);
  const result = await ReportServices.getDashboard(params, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: ReportMessages.DASHBOARD,
    data: result,
  });
});

const quickSearch = catchAsync(async (req: Request, res: Response) => {
  const result = await ReportServices.quickSearch(String(req.query.q ?? ""), actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: ReportMessages.SEARCH,
    data: result,
  });
});

const shipmentsReport = catchAsync(async (req: Request, res: Response) => {
  const params = pick(req.query, ["from", "to", "groupBy", "branchId", "status", "serviceTypeId", "cargoMode"]);
  const result = await ReportServices.shipmentsReport(params, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: ReportMessages.SHIPMENTS,
    data: result,
  });
});

// meta carries the paging plus the status summary (the UI reads res.data.meta.summary)
const exceptionsReport = catchAsync(async (req: Request, res: Response) => {
  const params = pick(req.query, ["from", "to", "type", "status", "branchId", "all"]);
  const options = pick(req.query, ["page", "limit"]);
  const result = await ReportServices.exceptionsReport(params, options, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: ReportMessages.EXCEPTIONS,
    meta: { ...result.meta, summary: result.summary, type: result.type, range: result.range } as any,
    data: result.data,
  });
});

const revenueReport = catchAsync(async (req: Request, res: Response) => {
  const params = pick(req.query, ["from", "to", "groupBy"]);
  const result = await ReportServices.revenueReport(params, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: ReportMessages.REVENUE,
    data: result,
  });
});

// meta carries the paging plus totals / aging / byCustomer (the UI reads res.data.meta.*)
const outstandingReport = catchAsync(async (req: Request, res: Response) => {
  const params = pick(req.query, ["customerId", "all"]);
  const options = pick(req.query, ["page", "limit"]);
  const result = await ReportServices.outstandingReport(params, options, actorOf(req));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: ReportMessages.OUTSTANDING,
    meta: {
      ...result.meta,
      asOf: result.asOf,
      totals: result.totals,
      aging: result.aging,
      byCustomer: result.byCustomer,
    } as any,
    data: result.data,
  });
});

export const ReportControllers = {
  dashboard,
  quickSearch,
  shipmentsReport,
  exceptionsReport,
  revenueReport,
  outstandingReport,
};
