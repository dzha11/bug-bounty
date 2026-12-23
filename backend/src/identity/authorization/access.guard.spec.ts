import {
  ForbiddenException,
  UnauthorizedException,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { SecurityEvents } from '../audit/security-events.js';
import type { TokenService } from '../auth/token.service.js';
import type {
  UsersRepository,
  UserWithRoles,
} from '../users/users.repository.js';
import { AccessGuard } from './access.guard.js';
import { Public, RequirePermissions } from './decorators.js';

class Routes {
  @Public() open() {}
  @RequirePermissions('users:read') adminOnly() {}
  undecorated() {}
}

function contextFor(handler: keyof Routes, authorization?: string) {
  const request: Record<string, unknown> = {
    headers: { authorization },
    method: 'GET',
    path: '/x',
    ip: '127.0.0.1',
  };
  const context = {
    getHandler: () => Routes.prototype[handler],
    getClass: () => Routes,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
  return { context, request };
}

function guardWith(user: object | null) {
  const tokens = {
    verify: async (t: string) => (t === 'good' ? 'user-1' : null),
  } as unknown as TokenService;
  const users = {
    findById: async () => user as UserWithRoles | null,
  } as unknown as UsersRepository;
  const events = {
    record: async () => {},
  } as unknown as SecurityEvents;
  return new AccessGuard(new Reflector(), tokens, users, events);
}

const admin = {
  id: 'user-1',
  email: 'a@x.kz',
  fullName: 'A',
  roles: ['admin'],
  status: 'active',
} as const;

describe('AccessGuard (deny by default)', () => {
  it('lets anyone call a public endpoint', async () => {
    expect(await guardWith(null).canActivate(contextFor('open').context)).toBe(
      true,
    );
  });

  it('requires a bearer token', async () => {
    await expect(
      guardWith(admin).canActivate(contextFor('adminOnly').context),
    ).rejects.toThrow(UnauthorizedException);
    await expect(
      guardWith(admin).canActivate(
        contextFor('adminOnly', 'Bearer bad').context,
      ),
    ).rejects.toThrow(UnauthorizedException);
    await expect(
      guardWith(admin).canActivate(
        contextFor('adminOnly', 'Basic good').context,
      ),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('allows a user with the permission and attaches the user', async () => {
    const { context, request } = contextFor('adminOnly', 'Bearer good');
    expect(await guardWith(admin).canActivate(context)).toBe(true);
    expect(request.user).toMatchObject({ id: 'user-1', roles: ['admin'] });
  });

  it('denies a user without the permission', async () => {
    const researcher = { ...admin, roles: ['researcher'] } as const;
    await expect(
      guardWith(researcher).canActivate(
        contextFor('adminOnly', 'Bearer good').context,
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('denies an endpoint that declares no permissions, even for an admin', async () => {
    await expect(
      guardWith(admin).canActivate(
        contextFor('undecorated', 'Bearer good').context,
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('denies blocked and deleted users even with a valid token', async () => {
    await expect(
      guardWith({ ...admin, status: 'blocked' }).canActivate(
        contextFor('adminOnly', 'Bearer good').context,
      ),
    ).rejects.toThrow(UnauthorizedException);
    await expect(
      guardWith(null).canActivate(
        contextFor('adminOnly', 'Bearer good').context,
      ),
    ).rejects.toThrow(UnauthorizedException);
  });
});
