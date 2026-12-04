import { Request, Response } from "express";
import status from "http-status";

import catchAsync from "../../../shared/catchAsync";
import sendResponse from "../../../shared/sendResponse";

import { getParam } from "../../../helpers/getParams";
import { AuthServices } from "./auth.service";

// The refresh token lives only in an httpOnly cookie (never in the JSON body).
// If the frontend and the API are on different sites (e.g. app.com and api.com),
// set COOKIE_SAME_SITE=none in .env (needs HTTPS).
const REFRESH_COOKIE = "refreshToken";
const isProduction = process.env.NODE_ENV === "production";
const sameSite = (process.env.COOKIE_SAME_SITE as "lax" | "strict" | "none") || "lax";

const cookieOptions = {
  httpOnly: true,
  secure: isProduction || sameSite === "none",
  sameSite,
  path: "/",
};

const setRefreshCookie = (res: Response, token: string) =>
  res.cookie(REFRESH_COOKIE, token, { ...cookieOptions, maxAge: 30 * 24 * 60 * 60 * 1000 });

const clearRefreshCookie = (res: Response) => res.clearCookie(REFRESH_COOKIE, cookieOptions);

// ===============================
// LOGIN
// ===============================

const loginUser = catchAsync(async (req: Request, res: Response) => {
  const result = await AuthServices.loginUser(req.body, req);

  const { refreshToken, ...others } = result;

  setRefreshCookie(res, refreshToken);

  sendResponse(res, {
    statusCode: status.OK,
    success: true,
    message: "Logged in Successfully",
    data: others,
  });
});

// ===============================
// REFRESH TOKEN
// ===============================

const refreshAccessToken = catchAsync(async (req: Request, res: Response) => {
  const token = req.cookies?.[REFRESH_COOKIE];

  let result;
  try {
    // the service answers 401 for a missing / bad token
    result = await AuthServices.refreshToken(token, req);
  } catch (error) {
    clearRefreshCookie(res);
    throw error;
  }

  const { refreshToken, ...others } = result;

  // rotation: the old token is revoked, the new one replaces it
  setRefreshCookie(res, refreshToken);

  sendResponse(res, {
    statusCode: status.OK,
    success: true,
    message: "Access Token Generated Successfully",
    data: others,
  });
});

// ===============================
// CHANGE PASSWORD
// ===============================
const changePassword = catchAsync(async (req, res) => {
  const result = await AuthServices.changePassword(req.user, req.body);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Password changed successfully",
    data: result,
  });
});
// ===============================
// LOGOUT
// ===============================

const logout = catchAsync(async (req: Request, res: Response) => {
  const token = req.cookies?.[REFRESH_COOKIE];

  const result = await AuthServices.logout(token);
  clearRefreshCookie(res);
  sendResponse(res, {
    statusCode: status.OK,
    success: true,
    message: "Logout successful",
    data: result,
  });
});

// ===============================
// LOGOUT ALL DEVICES
// ===============================

const logoutFromAllDevices = catchAsync(
  async (
    req: Request & {
      user?: any;
    },
    res: Response,
  ) => {
    // FIX: userType is required by the service
    const result = await AuthServices.logoutFromAllDevices(req.user.id);

    clearRefreshCookie(res);

    sendResponse(res, {
      statusCode: status.OK,
      success: true,

      message: "Logged out from all devices",
      data: result,
    });
  },
);

// ===============================
// GET MY DEVICES
// ===============================

const getMyDevices = catchAsync(
  async (
    req: Request & {
      user?: any;
    },
    res: Response,
  ) => {
    // FIX: userType is required by the service
    const result = await AuthServices.getMyDevices(req.user.id);

    sendResponse(res, {
      statusCode: status.OK,
      success: true,

      message: "Devices fetched successfully",

      data: result,
    });
  },
);

// ===============================
// REMOVE DEVICE
// ===============================

const removeDevice = catchAsync(
  async (
    req: Request & {
      user?: any;
    },
    res: Response,
  ) => {
    const id = getParam(req.params.id);
    // FIX: userType is required by the service
    const result = await AuthServices.removeDevice(id, req.user.id);

    sendResponse(res, {
      statusCode: status.OK,
      success: true,
      message: "Device removed successfully",
      data: result,
    });
  },
);

// ===============================
// FORGOT / RESET PASSWORD (reset also finishes a customer invite)
// ===============================

const forgotPassword = catchAsync(async (req: Request, res: Response) => {
  const result = await AuthServices.forgotPassword(req.body);

  sendResponse(res, {
    statusCode: status.OK,
    success: true,
    message: result.message,
    data: null,
  });
});

const resetPassword = catchAsync(async (req: Request, res: Response) => {
  await AuthServices.resetPassword(req.body);

  sendResponse(res, {
    statusCode: status.OK,
    success: true,
    message: "Your password is set. You can sign in now.",
    data: null,
  });
});

// ===============================
// CUSTOMER PORTAL
// ===============================

// website: an existing customer asks for portal access with their email
const customerSignup = catchAsync(async (req: Request, res: Response) => {
  const result = await AuthServices.customerSignup(req.body);

  sendResponse(res, {
    statusCode: status.OK,
    success: true,
    message: result.message,
    data: null,
  });
});

// staff: "Invite to portal" on a customer
const inviteCustomer = catchAsync(async (req: Request, res: Response) => {
  const result = await AuthServices.inviteCustomer(String(req.body?.customerId || ""), req.user.id);

  sendResponse(res, {
    statusCode: status.OK,
    success: true,
    message:
      result.status === "ACTIVE"
        ? "This customer already has an account. We emailed them a password reset link."
        : `Invite sent to ${result.email}`,
    data: result,
  });
});

export const AuthController = {
  loginUser,

  refreshToken: refreshAccessToken,

  changePassword,

  logout,
  logoutFromAllDevices,

  getMyDevices,
  removeDevice,

  forgotPassword,
  resetPassword,
  customerSignup,
  inviteCustomer,
};
