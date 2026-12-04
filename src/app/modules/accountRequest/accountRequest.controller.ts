import { Request, Response } from "express";
import httpStatus from "http-status";
import catchAsync from "../../../shared/catchAsync";
import pick from "../../../shared/pick";
import sendResponse from "../../../shared/sendResponse";
import { AccountRequestMessages } from "./accountRequest.constant";
import { AccountRequestServices } from "./accountRequest.service";

const actorOf = (req: Request) => ({ id: req.user.id, role: req.user.role });

// behind a proxy (Render, Nginx ...) set app.set("trust proxy", 1) so req.ip is the real client
const clientIp = (req: Request) => req.ip || req.socket?.remoteAddress || undefined;

const create = catchAsync(async (req: Request, res: Response) => {
  const result = await AccountRequestServices.create(req.body, clientIp(req));

  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: result.message,
    data: null,
  });
});

const getAll = catchAsync(async (req: Request, res: Response) => {
  const params = pick(req.query, ["status", "searchTerm"]);
  const options = pick(req.query, ["page", "limit"]);
  const result = await AccountRequestServices.getAll(params, options);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: AccountRequestMessages.RETRIEVED_ALL,
    meta: result.meta as any,
    data: result.data,
  });
});

const getById = catchAsync(async (req: Request, res: Response) => {
  const result = await AccountRequestServices.getById(String(req.params.id));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: AccountRequestMessages.RETRIEVED,
    data: result,
  });
});

const approve = catchAsync(async (req: Request, res: Response) => {
  const result = await AccountRequestServices.approve(String(req.params.id), actorOf(req), req.body);

  const message = result.inviteError
    ? `Approved, but the invite email was not sent: ${result.inviteError}`
    : `Approved. Invite sent to ${result.invite?.email}`;

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message,
    data: result,
  });
});

const reject = catchAsync(async (req: Request, res: Response) => {
  const result = await AccountRequestServices.reject(String(req.params.id), actorOf(req), req.body ?? {});

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: AccountRequestMessages.REJECTED,
    data: result,
  });
});

export const AccountRequestControllers = { create, getAll, getById, approve, reject };
