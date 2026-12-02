import type { CookieOptions, RequestHandler } from "express";
import { AppError } from "../../shared/errors/AppError.js";
import { env } from "../../config/env.js";
import { login, logout, registerOwner, rotateRefreshToken } from "./auth.service.js";
import type { LoginInput, RegisterInput } from "./auth.schemas.js";

const refreshTokenCookieName = "refreshToken";
const refreshTokenCookiePath = "/api/v1/auth";

const durationToMilliseconds = (duration: string): number => {
  const amount = Number.parseInt(duration.slice(0, -1), 10);

  switch (duration.at(-1)) {
    case "s":
      return amount * 1_000;
    case "m":
      return amount * 60_000;
    case "h":
      return amount * 3_600_000;
    case "d":
      return amount * 86_400_000;
    default:
      throw new Error("Invalid validated refresh-token lifetime");
  }
};

const refreshCookieOptions: CookieOptions = {
  httpOnly: true,
  secure:
    env.REFRESH_COOKIE_SAME_SITE === "none" || env.NODE_ENV === "production",
  sameSite: env.REFRESH_COOKIE_SAME_SITE,
  path: refreshTokenCookiePath,
};

const setRefreshTokenCookie = (
  res: Parameters<RequestHandler>[1],
  refreshToken: string
): void => {
  res.cookie(refreshTokenCookieName, refreshToken, {
    ...refreshCookieOptions,
    maxAge: durationToMilliseconds(env.JWT_REFRESH_TTL),
  });
};

const clearRefreshTokenCookie = (
  res: Parameters<RequestHandler>[1]
): void => {
  res.clearCookie(refreshTokenCookieName, refreshCookieOptions);
};

const getRefreshToken = (
  req: Parameters<RequestHandler>[0]
): string => {
  const refreshToken = req.cookies?.[refreshTokenCookieName];

  if (typeof refreshToken !== "string" || refreshToken.length === 0) {
    throw new AppError("Invalid or expired refresh token", 401);
  }

  return refreshToken;
};

const authResponseData = (
  result: Awaited<ReturnType<typeof registerOwner>>
) => ({
  accessToken: result.accessToken,
  user: result.user,
  organization: result.organization,
});

interface AuthResponse {
  success: true;
  data: ReturnType<typeof authResponseData>;
}

interface MeResponse {
  success: true;
  data: {
    user: {
      id: string;
      displayName: string;
      email: string;
      role: NonNullable<Parameters<RequestHandler>[0]["auth"]>["role"];
    };
    organization: {
      id: string;
      name: string;
      slug: string;
    };
  };
}

export const registerController: RequestHandler<
  Record<string, string>,
  AuthResponse,
  RegisterInput
> = async (req, res) => {
  const result = await registerOwner(req.body);
  setRefreshTokenCookie(res, result.refreshToken);
  res.status(201).json({ success: true, data: authResponseData(result) });
};

export const loginController: RequestHandler<
  Record<string, string>,
  AuthResponse,
  LoginInput
> = async (req, res) => {
  const result = await login(req.body);
  setRefreshTokenCookie(res, result.refreshToken);
  res.json({ success: true, data: authResponseData(result) });
};

export const refreshController: RequestHandler<
  Record<string, string>,
  AuthResponse
> = async (req, res) => {
  const result = await rotateRefreshToken(getRefreshToken(req));
  setRefreshTokenCookie(res, result.refreshToken);
  res.json({ success: true, data: authResponseData(result) });
};

export const logoutController: RequestHandler = async (req, res) => {
  try {
    await logout(getRefreshToken(req));
  } finally {
    clearRefreshTokenCookie(res);
  }

  res.json({ success: true, message: "Logged out" });
};

export const meController: RequestHandler<
  Record<string, string>,
  MeResponse
> = (req, res, next) => {
  if (!req.auth) {
    next(new AppError("Authentication required", 401));
    return;
  }

  res.json({
    success: true,
    data: {
      user: {
        ...req.auth.user,
        role: req.auth.role,
      },
      organization: req.auth.organization,
    },
  });
};
