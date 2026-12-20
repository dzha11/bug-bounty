import { post, request } from "./client";
import type {
  ActivateTotpResponse,
  LoginResponse,
  Me,
  MessageResponse,
  SessionResponse,
  TotpSetupResponse,
} from "./types";
import type { RequestBody } from "./client";

/** One function per auth endpoint (backend/src/identity/auth/auth.controller.ts). */
export const authApi = {
  register: (body: RequestBody<"/api/auth/register">) =>
    post<MessageResponse, "/api/auth/register">("/api/auth/register", body),

  verifyEmail: (token: string) =>
    post<MessageResponse, "/api/auth/verify-email">("/api/auth/verify-email", {
      token,
    }),

  resendVerification: (email: string) =>
    post<MessageResponse, "/api/auth/resend-verification">(
      "/api/auth/resend-verification",
      { email },
    ),

  acceptInvite: (token: string, password: string) =>
    post<MessageResponse, "/api/auth/accept-invite">(
      "/api/auth/accept-invite",
      { token, password },
    ),

  login: (email: string, password: string) =>
    post<LoginResponse, "/api/auth/login">("/api/auth/login", {
      email,
      password,
    }),

  setupTotp: (mfaToken: string) =>
    post<TotpSetupResponse, "/api/auth/2fa/setup">("/api/auth/2fa/setup", {
      mfaToken,
    }),

  activateTotp: (mfaToken: string, code: string) =>
    post<ActivateTotpResponse, "/api/auth/2fa/activate">(
      "/api/auth/2fa/activate",
      { mfaToken, code },
    ),

  verifySecondFactor: (
    mfaToken: string,
    factor: { code: string } | { recoveryCode: string },
  ) =>
    post<SessionResponse, "/api/auth/login/2fa">("/api/auth/login/2fa", {
      mfaToken,
      ...factor,
    }),

  refresh: () =>
    request<SessionResponse>("/api/auth/refresh", { method: "POST" }),

  logout: () => request<void>("/api/auth/logout", { method: "POST" }),

  me: (accessToken: string) =>
    request<Me>("/api/auth/me", { accessToken }),
};
