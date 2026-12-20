import { applyDecorators } from '@nestjs/common';
import { ApiBody, ApiQuery } from '@nestjs/swagger';
import { z, type ZodObject, type ZodType } from 'zod';

/** Name of the bearer security scheme in the OpenAPI document. */
export const BEARER_AUTH = 'access-token';
/** OpenAPI extension listing the permissions an operation needs (see RequirePermissions). */
export const PERMISSIONS_EXTENSION = 'x-required-permissions';

/**
 * Converts a zod schema to an OpenAPI 3.0 schema object. The docs are generated from the
 * same schemas that validate requests, so they can't drift apart. `io: 'input'` describes
 * what the client sends (before trimming, lower-casing and other transforms).
 */
export function toOpenApiSchema(schema: ZodType): Record<string, unknown> {
  return z.toJSONSchema(schema, {
    target: 'openapi-3.0',
    io: 'input',
    unrepresentable: 'any',
  }) as Record<string, unknown>;
}

/** Documents the request body of an endpoint with its zod schema. */
export const ApiZodBody = (schema: ZodType) =>
  ApiBody({ schema: toOpenApiSchema(schema) as never });

/** Documents each field of a zod object as a query parameter. */
export function ApiZodQuery(schema: ZodObject) {
  const json = toOpenApiSchema(schema) as {
    properties?: Record<string, Record<string, unknown>>;
    required?: string[];
  };
  return applyDecorators(
    ...Object.entries(json.properties ?? {}).map(([name, property]) =>
      ApiQuery({
        name,
        required: json.required?.includes(name) ?? false,
        schema: property as never,
      }),
    ),
  );
}
