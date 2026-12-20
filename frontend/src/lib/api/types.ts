/** Response shapes of the auth API (backend/src/identity/auth). */

export type Role =
  | "researcher"
  | "operator"
  | "agency"
  | "payment_committee"
  | "appeal_committee"
  | "admin";

export interface MessageResponse {
  message: string;
}

/** POST /api/auth/login */
export interface LoginResponse {
  mfaToken: string;
  /** `setup_totp` on the first login, when the account has no authenticator yet. */
  next: "totp" | "setup_totp";
}

/** POST /api/auth/2fa/setup */
export interface TotpSetupResponse {
  otpauthUri: string;
  qrCodeDataUrl: string;
  secret: string;
}

/** POST /api/auth/login/2fa and /api/auth/refresh. The refresh token comes as a cookie. */
export interface SessionResponse {
  accessToken: string;
  tokenType: "Bearer";
  /** Seconds until the access token expires. */
  expiresIn: number;
}

/** POST /api/auth/2fa/activate */
export interface ActivateTotpResponse extends SessionResponse {
  recoveryCodes: string[];
}

/** GET /api/auth/me */
export interface Me {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  /** Masked, e.g. 9901******12. */
  iin: string | null;
  roles: Role[];
  permissions: string[];
  twoFactorEnabled: boolean;
  createdAt: string;
}
