import type { NextConfig } from "next";

// The browser calls the API directly, so the CSP has to allow that origin.
const apiOrigin = new URL(
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001",
).origin;
const isDev = process.env.NODE_ENV === "development";

/**
 * Content Security Policy (NFR-05, OWASP ASVS 14.4). Scripts, styles, fonts and images come
 * only from this site; the only other origin the page may talk to is the API.
 * - 'unsafe-inline' for scripts: the App Router inlines its hydration data. A nonce-based
 *   policy would remove it, but it makes every page dynamic. Worth doing before production.
 * - 'unsafe-eval' only in development, for React's dev tools and fast refresh.
 * - img-src data: for the 2FA QR code, which the API returns as a data URL.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self' ${apiOrigin}${isDev ? " ws:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=()",
  },
  // Only honoured over HTTPS, so it does nothing on the local http:// stack.
  {
    key: "Strict-Transport-Security",
    value: "max-age=31536000; includeSubDomains",
  },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  agentRules: false,
  experimental: {
    agentFeedback: false,
    agentUpgrade: false,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
