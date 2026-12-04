import httpStatus from "http-status";
import config from "../config";
import ApiError from "../app/errors/ApiErrors";

// Cloudflare Turnstile (bot check) for public forms.
// Uses TURNSTILE_SECRET_KEY from .env (config.turnstile). When it is not set (local
// development) the check is skipped. If the project already has a Turnstile helper, use that.
export const verifyTurnstile = async (token: unknown, ip?: string) => {
  const secret = config.turnstile;
  if (!secret) return;

  if (typeof token !== "string" || !token) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Please complete the security check");
  }

  const body = new URLSearchParams({ secret, response: token });
  if (ip) body.set("remoteip", ip);

  let ok = false;

  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body,
    });
    const data = (await res.json()) as { success?: boolean };
    ok = data.success === true;
  } catch {
    ok = false;
  }

  if (!ok) {
    throw new ApiError(httpStatus.BAD_REQUEST, "Security check failed. Please try again.");
  }
};
