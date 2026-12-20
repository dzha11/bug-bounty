import type { paths } from "./schema";

/**
 * Small typed wrapper around fetch for the CyberHunt API.
 *
 * Request bodies are typed from the OpenAPI document (`npm run api:types` regenerates
 * schema.d.ts from /api/docs-json). The backend does not describe its responses yet,
 * so the response types live in ./types.ts.
 */

export const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001"
).replace(/\/$/, "");

type PostPath = {
  [P in keyof paths]: paths[P]["post"] extends never | undefined ? never : P;
}[keyof paths];

/** The JSON body that the OpenAPI document declares for POST `path`. */
export type RequestBody<P extends PostPath> = paths[P]["post"] extends {
  requestBody?: { content: { "application/json": infer B } };
}
  ? B
  : never;

export interface ApiIssue {
  path: string;
  message: string;
}

/** An error answer from the API, with NestJS's `message` and our validation `issues`. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly issues: ApiIssue[] = [],
  ) {
    super(message);
    this.name = "ApiError";
  }

  /** Field errors from a 400 answer, keyed by the field name. */
  fieldErrors(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const issue of this.issues) {
      const key = issue.path || "_";
      out[key] ??= issue.message;
    }
    return out;
  }
}

/** Thrown when the API can't be reached at all (backend down, CORS, offline). */
export class NetworkError extends Error {
  constructor() {
    super("network");
    this.name = "NetworkError";
  }
}

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  accessToken?: string | null;
  signal?: AbortSignal;
}

export async function request<T>(
  path: string,
  { method = "GET", body, accessToken, signal }: RequestOptions = {},
): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      // The refresh cookie is HttpOnly and limited to /api/auth. It is only sent and
      // stored when the request includes credentials.
      credentials: path.startsWith("/api/auth/") ? "include" : "omit",
      cache: "no-store",
      signal,
    });
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    throw new NetworkError();
  }

  if (res.status === 204) return undefined as T;
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) throw toApiError(res.status, data);
  return data as T;
}

/** POST with a body that is type-checked against the OpenAPI document. */
export function post<T, P extends PostPath>(
  path: P,
  body: RequestBody<P>,
  options: Omit<RequestOptions, "method" | "body"> = {},
): Promise<T> {
  return request<T>(path, { ...options, method: "POST", body });
}

function toApiError(status: number, data: unknown): ApiError {
  if (data && typeof data === "object") {
    const d = data as { message?: unknown; issues?: unknown };
    const message = Array.isArray(d.message)
      ? d.message.join(", ")
      : typeof d.message === "string"
        ? d.message
        : `HTTP ${status}`;
    const issues = Array.isArray(d.issues)
      ? (d.issues as ApiIssue[]).filter(
          (i) => typeof i?.message === "string",
        )
      : [];
    return new ApiError(status, message, issues);
  }
  return new ApiError(status, `HTTP ${status}`);
}
