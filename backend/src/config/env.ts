import { z } from 'zod';

/**
 * All configuration comes from environment variables and is validated once at startup,
 * so a missing secret stops the app instead of failing later at runtime.
 */
const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().positive().default(3001),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  /** Public URL of the web app, used in e-mail links. */
  APP_URL: z.url().default('http://localhost:3000'),

  /** HMAC key for access and MFA tokens (JWT, HS256). At least 32 characters. */
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must have at least 32 characters'),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce
    .number()
    .int()
    .positive()
    .default(15 * 60),
  MFA_TOKEN_TTL_SECONDS: z.coerce
    .number()
    .int()
    .positive()
    .default(5 * 60),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(7),
  /**
   * Send the refresh cookie only over HTTPS. Defaults to true in production. Set to false
   * only for a local stack on plain http://localhost.
   */
  COOKIE_SECURE: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),

  /** 32 random bytes, base64. Encrypts TOTP secrets at rest (AES-256-GCM). */
  DATA_ENCRYPTION_KEY: z
    .string()
    .refine(
      (v) => Buffer.from(v, 'base64').length === 32,
      'DATA_ENCRYPTION_KEY must be 32 bytes, base64',
    ),

  /** Swagger UI at /api/docs. Defaults to on, except in production. */
  SWAGGER_ENABLED: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),

  /** local = offline list of common passwords; hibp = Have I Been Pwned range API with local fallback. */
  PASSWORD_BREACH_CHECK: z.enum(['local', 'hibp']).default('local'),

  /**
   * Express "trust proxy": how many reverse proxies (nginx, a load balancer) sit in front of
   * the API. With 0 the client IP is the TCP peer. Behind a proxy that would be the proxy's IP
   * for every user, so all users would share one rate limit and the audit log would show the
   * wrong IP. Set it to the number of proxies you run, never more: a higher value lets clients
   * fake their IP with an X-Forwarded-For header.
   */
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),

  /** Requests per minute per IP on login, registration and other sensitive auth endpoints. */
  AUTH_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(10),
  /** Requests per minute per IP on all other endpoints. */
  RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(300),

  /**
   * console = write e-mails to the log (tests, CI); smtp = send them through SMTP_HOST.
   * Docker Compose uses smtp with Mailpit, a local inbox at http://localhost:8025.
   */
  MAIL_TRANSPORT: z.enum(['console', 'smtp']).default('console'),
  /** Sender shown in the inbox. A real domain needs SPF and DKIM records for it. */
  MAIL_FROM: z.string().min(3).default('CyberHunt KZ <noreply@cyberhunt.test>'),
  SMTP_HOST: z.string().default('localhost'),
  SMTP_PORT: z.coerce.number().int().positive().default(1025),
  /** true = TLS from the start (port 465). false = plain, upgraded with STARTTLS when offered. */
  SMTP_SECURE: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .default(false),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
});

export type Env = Omit<
  z.infer<typeof envSchema>,
  'COOKIE_SECURE' | 'SWAGGER_ENABLED'
> & {
  COOKIE_SECURE: boolean;
  SWAGGER_ENABLED: boolean;
};

/**
 * Secrets that are published in this repository (.env.example, the test setup). They are fine
 * for a laptop, but anyone can sign tokens with them, so production refuses to start with them.
 */
export const PUBLISHED_SECRETS: ReadonlySet<string> = new Set([
  'dev-only-jwt-secret-change-me-0123456789abcdef',
  'ZGV2LW9ubHkta2V5LWNoYW5nZS1tZS0wMTIzNDU2Nzg=',
  'test-only-jwt-secret-that-is-long-enough-1234567890',
  Buffer.alloc(32, 7).toString('base64'),
]);

function productionProblems(config: Env): string[] {
  if (config.NODE_ENV !== 'production') return [];
  const problems: string[] = [];
  if (PUBLISHED_SECRETS.has(config.JWT_SECRET))
    problems.push('  JWT_SECRET: uses the example value, generate your own');
  if (PUBLISHED_SECRETS.has(config.DATA_ENCRYPTION_KEY))
    problems.push(
      '  DATA_ENCRYPTION_KEY: uses the example value, generate your own',
    );
  return problems;
}

/**
 * The local Docker stack runs with NODE_ENV=production and the example secrets from
 * .env.example. ALLOW_EXAMPLE_SECRETS=true lets it start; never set it on a real server.
 */
function allowExampleSecrets(source: NodeJS.ProcessEnv): boolean {
  return source.ALLOW_EXAMPLE_SECRETS === 'true';
}

let cached: Env | undefined;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const problems = parsed.error.issues
      .map((i) => `  ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${problems}`);
  }
  const config: Env = {
    ...parsed.data,
    COOKIE_SECURE:
      parsed.data.COOKIE_SECURE ?? parsed.data.NODE_ENV === 'production',
    SWAGGER_ENABLED:
      parsed.data.SWAGGER_ENABLED ?? parsed.data.NODE_ENV !== 'production',
  };
  const problems = allowExampleSecrets(source)
    ? []
    : productionProblems(config);
  if (problems.length > 0) {
    throw new Error(
      `Invalid environment configuration:\n${problems.join('\n')}`,
    );
  }
  return config;
}

/** Validated environment, parsed once per process. */
export function env(): Env {
  cached ??= loadEnv();
  return cached;
}

export const ENV = Symbol('ENV');
