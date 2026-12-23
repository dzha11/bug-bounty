import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { SecurityEvents } from '../audit/security-events.js';
import { TokenService } from '../auth/token.service.js';
import { hasAllPermissions, type Permission } from '../domain/permissions.js';
import { UsersRepository } from '../users/users.repository.js';
import { IS_PUBLIC_KEY, PERMISSIONS_KEY, type AuthUser } from './decorators.js';

/**
 * Global guard: authentication + permission check on every endpoint (FR-03, NFR-01).
 *
 * 1. @Public() endpoints pass.
 * 2. Endpoints without @RequirePermissions() are denied, even for admins: a forgotten
 *    decorator fails closed instead of opening the endpoint.
 * 3. The bearer token must be a valid access token.
 * 4. The user is loaded from the database on every request, so blocking a user or
 *    removing a role takes effect immediately, not when the token expires.
 * 5. The user's roles must grant every required permission.
 *
 * Object-level checks (own report, own agency) are done by the services, using the user.
 */
@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
    private readonly users: UsersRepository,
    private readonly events: SecurityEvents,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets))
      return true;

    const required = this.reflector.getAllAndOverride<Permission[] | undefined>(
      PERMISSIONS_KEY,
      targets,
    );
    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthUser }>();

    const userId = await this.authenticate(request);
    const user = await this.users.findById(userId);
    if (!user || user.status !== 'active')
      throw new UnauthorizedException('Not authenticated');

    if (
      !required ||
      required.length === 0 ||
      !hasAllPermissions(user.roles, required)
    ) {
      await this.events.record({
        type: 'access.denied',
        actorId: user.id,
        ip: request.ip,
        details: {
          method: request.method,
          path: request.path,
          required: required ?? 'none declared',
        },
      });
      throw new ForbiddenException('You do not have permission to do this');
    }

    request.user = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      roles: user.roles,
    };
    return true;
  }

  private async authenticate(request: Request): Promise<string> {
    const [scheme, token] = (request.headers.authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token)
      throw new UnauthorizedException('Not authenticated');
    const userId = await this.tokens.verify(token, 'access');
    if (!userId) throw new UnauthorizedException('Not authenticated');
    return userId;
  }
}
