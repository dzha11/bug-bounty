import type { INestApplication } from '@nestjs/common';
import {
  DocumentBuilder,
  SwaggerModule,
  type OpenAPIObject,
} from '@nestjs/swagger';
import {
  BEARER_AUTH,
  PERMISSIONS_EXTENSION,
} from './common/openapi/zod-openapi.js';
import { env } from './config/env.js';

/**
 * OpenAPI document and Swagger UI.
 * UI: /api/docs, JSON: /api/docs-json (for generating the typed frontend client).
 * Off in production unless SWAGGER_ENABLED=true. The page shows only the API shape,
 * never data or secrets, and every endpoint still needs its normal token.
 */
export function setupOpenApi(app: INestApplication): void {
  if (!env().SWAGGER_ENABLED) return;
  const config = new DocumentBuilder()
    .setTitle('CyberHunt KZ API')
    .setDescription(
      [
        'State bug bounty platform of Kazakhstan.',
        '',
        '**Sign in:** `POST /auth/login` returns an `mfaToken`. On the first login, call `/auth/2fa/setup` and',
        '`/auth/2fa/activate`; later, call `/auth/login/2fa`. Copy the `accessToken` from the answer, press',
        '**Authorize** and paste it. The refresh token is set as an HttpOnly cookie.',
        '',
        'Endpoints with a lock need a token. Their description lists the permissions they need.',
      ].join('\n'),
    )
    .setVersion('0.1')
    .addBearerAuth(
      { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      BEARER_AUTH,
    )
    .build();
  const document = SwaggerModule.createDocument(app, config);
  describePermissions(document);
  SwaggerModule.setup('api/docs', app, document, {
    jsonDocumentUrl: 'api/docs-json',
    customSiteTitle: 'CyberHunt KZ API',
    swaggerOptions: { persistAuthorization: true },
  });
}

/** Adds "Needs permission: ..." to the description of every protected operation. */
function describePermissions(document: OpenAPIObject): void {
  for (const pathItem of Object.values(document.paths)) {
    for (const operation of Object.values(pathItem) as Array<
      Record<string, unknown>
    >) {
      const permissions = operation?.[PERMISSIONS_EXTENSION] as
        string[] | undefined;
      if (!permissions) continue;
      const line = `**Needs permission:** ${permissions.map((p) => `\`${p}\``).join(', ')}`;
      operation.description = operation.description
        ? `${operation.description}\n\n${line}`
        : line;
    }
  }
}
