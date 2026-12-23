import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants.js';
import { DiscoveryService, MetadataScanner, Reflector } from '@nestjs/core';
import {
  IS_PUBLIC_KEY,
  PERMISSIONS_KEY,
} from '../src/identity/authorization/decorators.js';
import { ROLES, type Role } from '../src/identity/domain/roles.js';
import {
  createTestApp,
  randomUUID,
  userWithRoles,
  type TestApp,
} from './helpers.js';

/**
 * NFR-01 AC1 / FR-03 AC2: the role x endpoint matrix.
 * Every endpoint of the API must be listed here, either as public or with the exact set
 * of roles allowed to call it. Adding an endpoint without updating this table fails the test.
 */
const PUBLIC = 'public' as const;
type Allowed = typeof PUBLIC | readonly Role[];

const MATRIX: Record<string, Allowed> = {
  'GET /api/health': PUBLIC,
  'POST /api/auth/register': PUBLIC,
  'POST /api/auth/verify-email': PUBLIC,
  'POST /api/auth/resend-verification': PUBLIC,
  'POST /api/auth/accept-invite': PUBLIC,
  'POST /api/auth/login': PUBLIC,
  'POST /api/auth/2fa/setup': PUBLIC,
  'POST /api/auth/2fa/activate': PUBLIC,
  'POST /api/auth/login/2fa': PUBLIC,
  'POST /api/auth/refresh': PUBLIC,
  'POST /api/auth/logout': PUBLIC,
  'GET /api/auth/me': ROLES,
  'GET /api/users': ['admin'],
  'GET /api/users/:id': ['admin'],
  'POST /api/users': ['admin'],
  'PUT /api/users/:id/roles': ['admin'],
  'POST /api/users/:id/block': ['admin'],
  'POST /api/users/:id/unblock': ['admin'],
  'GET /api/audit': ['admin'],
  'GET /api/audit/verify': ['admin'],
};

interface Route {
  key: string;
  method: string;
  path: string;
  isPublic: boolean;
  permissions: string[] | undefined;
}

function discoverRoutes(t: TestApp): Route[] {
  const discovery = t.app.get(DiscoveryService);
  const scanner = t.app.get(MetadataScanner);
  const reflector = t.app.get(Reflector);
  const routes: Route[] = [];
  for (const wrapper of discovery.getControllers()) {
    const controller = wrapper.metatype as
      (new (...args: unknown[]) => unknown) | undefined;
    if (!controller) continue;
    const base = String(Reflect.getMetadata(PATH_METADATA, controller) ?? '');
    const proto = controller.prototype as Record<string, unknown>;
    for (const name of scanner.getAllMethodNames(proto)) {
      const handler = proto[name] as object;
      const sub = Reflect.getMetadata(PATH_METADATA, handler) as
        string | undefined;
      if (sub === undefined) continue;
      const method =
        RequestMethod[
          Reflect.getMetadata(METHOD_METADATA, handler) as RequestMethod
        ];
      const path = ['/api', base, sub]
        .map((p) => p.replace(/^\/|\/$/g, ''))
        .filter(Boolean)
        .join('/');
      routes.push({
        key: `${method} /${path}`,
        method,
        path: `/${path}`,
        isPublic: !!reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
          handler as never,
          controller,
        ]),
        permissions: reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
          handler as never,
          controller,
        ]),
      });
    }
  }
  return routes;
}

let t: TestApp;
let routes: Route[];
const tokens = {} as Record<Role, string>;

beforeAll(async () => {
  t = await createTestApp();
  routes = discoverRoutes(t);
  for (const role of ROLES)
    tokens[role] = (await userWithRoles(t, [role])).token;
});
afterAll(async () => {
  await t.close();
});

describe('role x endpoint matrix (NFR-01, FR-03)', () => {
  it('lists every endpoint of the API, and nothing that does not exist', () => {
    expect(routes.map((r) => r.key).sort()).toEqual(Object.keys(MATRIX).sort());
  });

  it('every endpoint is either public or declares permissions (deny by default)', () => {
    for (const r of routes) {
      expect(r.isPublic || (r.permissions?.length ?? 0) > 0, r.key).toBe(true);
      expect(r.isPublic, r.key).toBe(MATRIX[r.key] === PUBLIC);
    }
  });

  const protectedRoutes = Object.entries(MATRIX).filter(
    ([, allowed]) => allowed !== PUBLIC,
  ) as [string, readonly Role[]][];

  it.each(protectedRoutes)('%s without a token -> 401', async (key) => {
    const [method, path] = key.split(' ');
    const url = path.replace(':id', randomUUID());
    await t.http()[method.toLowerCase() as 'get'](url).expect(401);
  });

  const cases = protectedRoutes.flatMap(([key, allowed]) =>
    ROLES.map((role) => [key, role, allowed.includes(role)] as const),
  );

  it.each(cases)('%s as %s -> allowed: %s', async (key, role, allowed) => {
    const [method, path] = key.split(' ');
    const url = path.replace(':id', randomUUID());
    const res = await t
      .http()
      [method.toLowerCase() as 'get'](url)
      .set('Authorization', `Bearer ${tokens[role]}`)
      .send({});
    if (allowed) {
      // Past the guard: the handler answers (200, or 400 / 404 for the dummy body and id).
      expect([401, 403]).not.toContain(res.status);
    } else {
      expect(res.status).toBe(403);
    }
  });
});
