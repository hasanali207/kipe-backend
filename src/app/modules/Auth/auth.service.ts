import { Prisma, User, UserRole } from "@prisma/client";
import * as bcrypt from "bcrypt";
import crypto from "crypto";
import httpStatus from "http-status";
import { Secret } from "jsonwebtoken";
import { UAParser } from "ua-parser-js";
import config from "../../../config";
import { jwtHelpers } from "../../../helpers/jwtHelpers";
import { escapeHtml, sendEmail } from "../../../helpers/sendEmail";
import prisma from "../../../shared/prisma";
import ApiError from "../../errors/ApiErrors";

// ===============================
// CONSTANTS & TYPES
// ===============================

const MAX_DEVICES = 3;
const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // keep in sync with config.jwt.refresh_token_expires_in
const MIN_PASSWORD_LENGTH = 8;
const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // password reset link: 1 hour
const INVITE_TOKEN_TTL_MS = 72 * 60 * 60 * 1000; // customer portal invite: 3 days
const FRONTEND_URL = (process.env.FRONTEND_URL || "http://localhost:3000").replace(/\/$/, "");

// Same answer whether or not the email exists (no account enumeration)
const GENERIC_RESET_MESSAGE = "If an account exists for this email, we have sent a password reset link.";
const GENERIC_SIGNUP_MESSAGE =
  "If we have shipments under this email, we have sent you a link to set up your account. " +
  "No email? Ask our team to send you an invite.";
const SALT_ROUNDS = Number(process.env.BCRYPT_SALT_ROUNDS) || 12;

// Used to keep response time similar when the email doesn't exist
// (prevents user enumeration through timing).
const DUMMY_HASH = bcrypt.hashSync("dummy-password-for-timing", SALT_ROUNDS);

interface LoginPayload {
  email: string;
  password: string;
}

type SafeUser = Pick<
  User,
  "id" | "name" | "email" | "role" | "preferredLocale"
>;

// ===============================
// HELPERS
// ===============================

const hashToken = (token: string) =>
  crypto.createHash("sha256").update(token).digest("hex");

const toSafeUser = (user: User): SafeUser => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  preferredLocale: user.preferredLocale,
});

const getDeviceInfo = (req: any) => {
  const rawUserAgent = String(req?.headers?.["user-agent"] || "");

  const parser = new UAParser(rawUserAgent);
  const result = parser.getResult();

  const browser = [
    result.browser.name || "Unknown Browser",
    result.browser.version,
  ]
    .filter(Boolean)
    .join(" ");
  const os = [result.os.name || "Unknown OS", result.os.version]
    .filter(Boolean)
    .join(" ");
  const deviceType = result.device.type || "Desktop";

  return {
    rawUserAgent,
    deviceInfo: `${browser} on ${os} (${deviceType})`,
  };
};

const generateTokens = (user: User) => {
  const payload = {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  };

  const accessToken = jwtHelpers.generateToken(
    payload,
    config.jwt.jwt_secret as Secret,
    config.jwt.expires_in as string,
  );

  const refreshToken = jwtHelpers.generateToken(
    { ...payload, jti: crypto.randomUUID() },
    config.jwt.refresh_token_secret as Secret,
    config.jwt.refresh_token_expires_in as string,
  );

  return { accessToken, refreshToken };
};

// Keeps at most MAX_DEVICES active sessions: revokes the oldest ones
// so that there is room for exactly one new session.
const enforceDeviceLimit = async (
  tx: Prisma.TransactionClient,
  userId: string,
) => {
  const active = await tx.refreshToken.findMany({
    where: { userId, isRevoked: false, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });

  const excess = active.length - (MAX_DEVICES - 1);

  if (excess > 0) {
    await tx.refreshToken.updateMany({
      where: { id: { in: active.slice(0, excess).map((s) => s.id) } },
      data: { isRevoked: true },
    });
  }
};

const saveRefreshToken = (
  tx: Prisma.TransactionClient,
  userId: string,
  refreshToken: string,
  req: any,
) => {
  const { rawUserAgent, deviceInfo } = getDeviceInfo(req);

  return tx.refreshToken.create({
    data: {
      userId,
      tokenHash: hashToken(refreshToken),
      ipAddress: req?.ip || null,
      userAgent: rawUserAgent || null,
      deviceInfo,
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
    },
  });
};

// ===============================
// LOGIN
// ===============================

const loginUser = async (payload: LoginPayload, req: any) => {
  const email = String(payload.email || "")
    .trim()
    .toLowerCase();
  const password = String(payload.password || "");

  if (!email || !password) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      "Email and password are required",
    );
  }

  const user = await prisma.user.findUnique({ where: { email } });

  // Always run bcrypt so response time doesn't reveal if the email exists.
  const isCorrectPassword = await bcrypt.compare(
    password,
    user?.password ?? DUMMY_HASH,
  );

  if (!user || !isCorrectPassword) {
    throw new ApiError(httpStatus.UNAUTHORIZED, "Invalid email or password");
  }

  if (!user.isActive) {
    throw new ApiError(httpStatus.FORBIDDEN, "Your account is deactivated");
  }

  const { accessToken, refreshToken } = generateTokens(user);

  await prisma.$transaction(async (tx) => {
    await enforceDeviceLimit(tx, user.id);
    await saveRefreshToken(tx, user.id, refreshToken, req);
  });

  return {
    accessToken,
    refreshToken,
    user: toSafeUser(user),
  };
};

// ===============================
// REFRESH TOKEN (with rotation + reuse detection)
// ===============================

const refreshToken = async (token: string, req: any) => {
  if (!token) {
    throw new ApiError(httpStatus.UNAUTHORIZED, "You are not authorized");
  }

  try {
    jwtHelpers.verifyToken(token, config.jwt.refresh_token_secret as Secret);
  } catch {
    throw new ApiError(httpStatus.UNAUTHORIZED, "You are not authorized");
  }

  const tokenHash = hashToken(token);

  const existingToken = await prisma.refreshToken.findUnique({
    where: { tokenHash },
  });

  if (!existingToken) {
    throw new ApiError(httpStatus.UNAUTHORIZED, "Refresh token not found");
  }

  // A revoked token being used again => possible theft. Kill all sessions.
  if (existingToken.isRevoked) {
    await prisma.refreshToken.updateMany({
      where: { userId: existingToken.userId, isRevoked: false },
      data: { isRevoked: true },
    });
    throw new ApiError(httpStatus.UNAUTHORIZED, "Refresh token revoked");
  }

  if (existingToken.expiresAt < new Date()) {
    throw new ApiError(httpStatus.UNAUTHORIZED, "Refresh token expired");
  }

  const user = await prisma.user.findUnique({
    where: { id: existingToken.userId },
  });

  if (!user || !user.isActive) {
    throw new ApiError(httpStatus.UNAUTHORIZED, "User not found or inactive");
  }

  const { accessToken, refreshToken: newRefreshToken } = generateTokens(user);

  await prisma.$transaction(async (tx) => {
    // updateMany + isRevoked:false guard prevents two parallel requests
    // from rotating the same token twice.
    const revoked = await tx.refreshToken.updateMany({
      where: { id: existingToken.id, isRevoked: false },
      data: { isRevoked: true },
    });

    if (revoked.count === 0) {
      throw new ApiError(httpStatus.UNAUTHORIZED, "Refresh token revoked");
    }

    await saveRefreshToken(tx, user.id, newRefreshToken, req);
  });

  return {
    accessToken,
    refreshToken: newRefreshToken,
    user: toSafeUser(user),
  };
};

// ===============================
// CHANGE PASSWORD
// ===============================

const changePassword = async (
  user: { id: string },
  payload: { currentPassword: string; newPassword: string },
) => {
  const { currentPassword, newPassword } = payload;

  if (!currentPassword || !newPassword) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      "Current password and new password are required",
    );
  }

  if (newPassword.length < MIN_PASSWORD_LENGTH) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      `New password must be at least ${MIN_PASSWORD_LENGTH} characters long`,
    );
  }

  if (currentPassword === newPassword) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      "New password must be different from current password",
    );
  }

  const existingUser = await prisma.user.findUnique({ where: { id: user.id } });

  if (!existingUser) {
    throw new ApiError(httpStatus.NOT_FOUND, "User not found");
  }

  const isPasswordMatched = await bcrypt.compare(
    currentPassword,
    existingUser.password,
  );

  if (!isPasswordMatched) {
    throw new ApiError(
      httpStatus.UNAUTHORIZED,
      "Current password is incorrect",
    );
  }

  const hashedPassword = await bcrypt.hash(newPassword, SALT_ROUNDS);

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { password: hashedPassword },
    }),
    // Password changed => sign out every device; user must log in again.
    prisma.refreshToken.updateMany({
      where: { userId: user.id, isRevoked: false },
      data: { isRevoked: true },
    }),
  ]);

  return null;
};

// ===============================
// LOGOUT
// ===============================

const logout = async (token: string) => {
  if (token) {
    await prisma.refreshToken.updateMany({
      where: { tokenHash: hashToken(token) },
      data: { isRevoked: true },
    });
  }

  return { message: "Logout successful" };
};

// ===============================
// LOGOUT ALL DEVICES
// ===============================

const logoutFromAllDevices = async (userId: string) => {
  await prisma.refreshToken.updateMany({
    where: { userId, isRevoked: false },
    data: { isRevoked: true },
  });

  return { message: "Logged out from all devices" };
};

// ===============================
// GET MY DEVICES
// ===============================

const getMyDevices = async (userId: string) => {
  return prisma.refreshToken.findMany({
    where: {
      userId,
      isRevoked: false,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      ipAddress: true,
      userAgent: true,
      deviceInfo: true,
      createdAt: true,
      expiresAt: true,
    },
  });
};

// ===============================
// REMOVE DEVICE
// ===============================

const removeDevice = async (sessionId: string, userId: string) => {
  const result = await prisma.refreshToken.updateMany({
    where: { id: sessionId, userId, isRevoked: false },
    data: { isRevoked: true },
  });

  if (result.count === 0) {
    throw new ApiError(httpStatus.NOT_FOUND, "Session not found");
  }

  return { message: "Device removed successfully" };
};


// ===============================
// PASSWORD LINKS (reset + customer invite)
// Both use the PasswordResetToken table and the same /reset-password page.
// ===============================

const companyName = async () => {
  const setting = await prisma.companySetting.findUnique({
    where: { id: "default" },
    select: { companyName: true },
  });

  return setting?.companyName || "Our company";
};

// New single-use link; any older unused link of the user stops working
const issuePasswordToken = async (userId: string, ttlMs: number) => {
  const token = crypto.randomBytes(32).toString("hex");

  await prisma.$transaction([
    prisma.passwordResetToken.updateMany({
      where: { userId, usedAt: null },
      data: { usedAt: new Date() },
    }),
    prisma.passwordResetToken.create({
      data: {
        userId,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + ttlMs),
      },
    }),
  ]);

  return token;
};

const sendResetEmail = async (user: { id: string; name: string; email: string }) => {
  const token = await issuePasswordToken(user.id, RESET_TOKEN_TTL_MS);
  const link = `${FRONTEND_URL}/reset-password?token=${token}`;
  const company = await companyName();

  await sendEmail({
    to: user.email,
    subject: `Reset your ${company} password`,
    text: `Hi ${user.name},\n\nUse this link to set a new password (valid for 1 hour):\n${link}\n\nIf you did not ask for this, you can ignore this email.`,
    html: `<p>Hi ${escapeHtml(user.name)},</p>
<p>Use the button below to set a new password. The link is valid for 1 hour.</p>
<p><a href="${link}" style="display:inline-block;padding:10px 18px;background:#2563eb;color:#fff;border-radius:6px;text-decoration:none">Reset password</a></p>
<p style="color:#64748b;font-size:13px">If you did not ask for this, you can ignore this email.</p>`,
  });
};

const sendInviteEmail = async (user: { id: string; name: string; email: string }) => {
  const token = await issuePasswordToken(user.id, INVITE_TOKEN_TTL_MS);
  const link = `${FRONTEND_URL}/reset-password?token=${token}&invite=1`;
  const company = await companyName();

  await sendEmail({
    to: user.email,
    subject: `Your ${company} customer account`,
    text: `Hi ${user.name},\n\nYou can now track your shipments, invoices and payments online.\nSet your password here (valid for 3 days):\n${link}\n\nThen sign in at ${FRONTEND_URL}/login with ${user.email}.`,
    html: `<p>Hi ${escapeHtml(user.name)},</p>
<p>You can now track your shipments, invoices and payments with ${escapeHtml(company)} online.</p>
<p><a href="${link}" style="display:inline-block;padding:10px 18px;background:#2563eb;color:#fff;border-radius:6px;text-decoration:none">Set your password</a></p>
<p>The link is valid for 3 days. After that, sign in at <a href="${FRONTEND_URL}/login">${FRONTEND_URL}/login</a> with ${escapeHtml(user.email)}.</p>`,
  });
};

// ===============================
// FORGOT PASSWORD
// ===============================

const forgotPassword = async (payload: { email: string }) => {
  const email = String(payload?.email || "").trim().toLowerCase();

  if (!email) throw new ApiError(httpStatus.BAD_REQUEST, "Email is required");

  const user = await prisma.user.findUnique({ where: { email } });

  if (user?.isActive) {
    try {
      await sendResetEmail(user);
    } catch (error) {
      console.error("[forgotPassword] could not send email", error);
    }
  }

  return { message: GENERIC_RESET_MESSAGE };
};

// ===============================
// RESET PASSWORD (also finishes a customer invite)
// ===============================

const resetPassword = async (payload: { token: string; newPassword: string }) => {
  const token = String(payload?.token || "");
  const newPassword = String(payload?.newPassword || "");

  if (!token) throw new ApiError(httpStatus.BAD_REQUEST, "The link is invalid");

  if (newPassword.length < MIN_PASSWORD_LENGTH) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      `Password must be at least ${MIN_PASSWORD_LENGTH} characters long`,
    );
  }

  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });

  if (!record || record.usedAt || record.expiresAt < new Date()) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      "This link is invalid or has expired. Please ask for a new one.",
    );
  }

  if (!record.user.isActive) {
    throw new ApiError(httpStatus.FORBIDDEN, "Your account is deactivated");
  }

  const hashedPassword = await bcrypt.hash(newPassword, SALT_ROUNDS);

  await prisma.$transaction(async (tx) => {
    // the usedAt guard stops the same link working twice in parallel
    const used = await tx.passwordResetToken.updateMany({
      where: { id: record.id, usedAt: null },
      data: { usedAt: new Date() },
    });

    if (used.count === 0) {
      throw new ApiError(httpStatus.BAD_REQUEST, "This link has already been used");
    }

    await tx.user.update({
      where: { id: record.userId },
      data: {
        password: hashedPassword,
        // opening the emailed link proves the email belongs to them
        emailVerifiedAt: record.user.emailVerifiedAt ?? new Date(),
      },
    });

    await tx.refreshToken.updateMany({
      where: { userId: record.userId, isRevoked: false },
      data: { isRevoked: true },
    });
  });

  return null;
};

// ===============================
// CUSTOMER PORTAL INVITE
// Creates (or reuses) the CUSTOMER login of a customer record and emails the set-password link.
// Used by staff ("Invite to portal") and by the website sign-up below.
// ===============================

const inviteCustomer = async (customerId: string, actorId?: string) => {
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    include: { user: true },
  });

  if (!customer) throw new ApiError(httpStatus.NOT_FOUND, "Customer not found");
  if (!customer.isActive) throw new ApiError(httpStatus.BAD_REQUEST, "This customer is inactive");

  const email = customer.email?.trim().toLowerCase();
  if (!email) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Add an email address to the customer before inviting them");
  }

  let user = customer.user;

  if (user) {
    if (user.role !== UserRole.CUSTOMER) {
      throw new ApiError(httpStatus.CONFLICT, "This customer is linked to a staff login");
    }

    if (!user.isActive) {
      throw new ApiError(httpStatus.BAD_REQUEST, "This customer's login is deactivated. Activate it from Users first.");
    }

    // already set up: send a reset link instead of a new invite
    if (user.emailVerifiedAt) {
      await sendResetEmail(user);
      return { customerId, userId: user.id, email: user.email, status: "ACTIVE" as const };
    }

    // not set up yet: keep the login email in step with the customer record
    if (user.email !== email) {
      const taken = await prisma.user.findUnique({ where: { email }, select: { id: true } });
      if (taken && taken.id !== user.id) {
        throw new ApiError(httpStatus.CONFLICT, "Another login already uses this email address");
      }

      user = await prisma.user.update({ where: { id: user.id }, data: { email, name: customer.name } });
    }
  } else {
    const taken = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (taken) throw new ApiError(httpStatus.CONFLICT, "Another login already uses this email address");

    // unusable random password until they set their own from the email
    const placeholder = await bcrypt.hash(crypto.randomBytes(32).toString("hex"), SALT_ROUNDS);

    user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          name: customer.name,
          email,
          phone: customer.phone,
          password: placeholder,
          role: UserRole.CUSTOMER,
        },
      });

      // userId is unique: if two invites race, the second one fails here
      await tx.customer.update({ where: { id: customer.id }, data: { userId: created.id } });

      if (actorId) {
        await tx.auditLog.create({
          data: {
            userId: actorId,
            action: "INVITE_CUSTOMER",
            entity: "Customer",
            entityId: customer.id,
            newData: { userId: created.id, email },
          },
        });
      }

      return created;
    });
  }

  await sendInviteEmail(user);

  return { customerId, userId: user.id, email: user.email, status: "INVITED" as const };
};

// ===============================
// CUSTOMER SIGN-UP (website /register)
// Only for people who are already customers: the email must be on exactly one customer record.
// Always answers the same way, whether or not anything was sent.
// ===============================

const customerSignup = async (payload: { email: string }) => {
  const email = String(payload?.email || "").trim().toLowerCase();

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Please enter a valid email address");
  }

  const matches = await prisma.customer.findMany({
    where: { email: { equals: email, mode: "insensitive" }, isActive: true },
    select: { id: true },
    take: 2,
  });

  if (matches.length === 1) {
    try {
      await inviteCustomer(matches[0].id);
    } catch (error) {
      // e.g. the email belongs to a staff login: say nothing, staff can sort it out
      console.warn("[customerSignup] no invite sent", (error as Error).message);
    }
  }

  return { message: GENERIC_SIGNUP_MESSAGE };
};

// ===============================
// EXPORT
// ===============================

export const AuthServices = {
  loginUser,
  refreshToken,
  changePassword,
  logout,
  logoutFromAllDevices,
  getMyDevices,
  removeDevice,
  forgotPassword,
  resetPassword,
  inviteCustomer,
  customerSignup,
};
