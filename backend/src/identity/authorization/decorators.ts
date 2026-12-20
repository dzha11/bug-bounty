import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import type { Permission } from '../domain/permissions.js';
import type { Role } from '../domain/roles.js';

export const IS_PUBLIC_KEY = 'auth:public';
export const PERMISSIONS_KEY = 'auth:permissions';

/** The endpoint needs no login (registration, login, health, public catalog). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/**
 * The caller must be logged in and hold ALL of these permissions.
 * Every non-public endpoint must have this decorator: without it the guard denies
 * the request (deny by default, FR-03 AC1).
 */
export const RequirePermissions = (
  ...permissions: [Permission, ...Permission[]]
) => SetMetadata(PERMISSIONS_KEY, permissions);

/** The authenticated user, attached to the request by the AccessGuard. */
export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  roles: Role[];
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser =>
    ctx.switchToHttp().getRequest().user,
);
