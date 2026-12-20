import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { env } from './config/env.js';
import { setupOpenApi } from './openapi.js';

/** Shared by main.ts and the e2e tests, so tests run the same HTTP setup as production. */
export function configureApp(app: INestApplication): void {
  const config = env();
  app.setGlobalPrefix('api');
  // Security headers (NFR-05): HSTS, no sniffing, frame denial, CSP for API responses.
  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({
    origin: config.CORS_ORIGIN.split(',').map((o) => o.trim()),
    credentials: true, // the refresh-token cookie
  });
  const express = (app as NestExpressApplication)
    .getHttpAdapter()
    .getInstance();
  express.disable('x-powered-by');
  app.enableShutdownHooks();
  setupOpenApi(app);
}
