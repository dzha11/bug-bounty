import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ENV, type Env } from '../../config/env.js';
import { SecurityEvents } from '../audit/security-events.js';
import { TokenService } from '../auth/token.service.js';
import { UserTokensService } from '../auth/user-tokens.service.js';
import type { AuthUser } from '../authorization/decorators.js';
import { maskIin } from '../domain/iin.js';
import { findRoleConflict, type Role } from '../domain/roles.js';
import { MAILER, type Mailer } from '../mail/mailer.js';
import { inviteEmail } from '../mail/templates.js';
import type {
  BlockUserDto,
  CreateStaffUserDto,
  ListUsersQuery,
} from '../auth/auth.schemas.js';
import { UsersRepository, type UserWithRoles } from './users.repository.js';

/** What an administrator sees about a user. Personal data is masked (NFR-13). */
export function toUserView(user: UserWithRoles) {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    iin: maskIin(user.iin),
    roles: user.roles,
    status: user.status,
    blockedReason: user.blockedReason,
    twoFactorEnabled: !!user.totpEnabledAt,
    createdAt: user.createdAt,
  };
}

/** Staff account and role administration (role AD). */
@Injectable()
export class UsersService {
  constructor(
    private readonly users: UsersRepository,
    private readonly userTokens: UserTokensService,
    private readonly tokens: TokenService,
    private readonly events: SecurityEvents,
    @Inject(MAILER) private readonly mailer: Mailer,
    @Inject(ENV) private readonly config: Env,
  ) {}

  async list(query: ListUsersQuery) {
    const { items, total } = await this.users.list(query);
    return {
      items: items.map(toUserView),
      total,
      limit: query.limit,
      offset: query.offset,
    };
  }

  async get(id: string) {
    return toUserView(await this.require(id));
  }

  /**
   * Creates a staff account and e-mails an invitation link. The administrator never
   * chooses or sees the password: the staff member sets it when accepting the invite.
   */
  async createStaff(actor: AuthUser, dto: CreateStaffUserDto) {
    const roles = unique(dto.roles);
    assertNoConflict(roles);
    if (await this.users.existsByEmailOrIin(dto.email, null)) {
      throw new ConflictException('An account with this e-mail already exists');
    }
    const user = await this.users.create(
      {
        email: dto.email,
        fullName: dto.fullName,
        phone: dto.phone ?? null,
        status: 'pending_verification',
      },
      roles,
      actor.id,
    );
    const token = await this.userTokens.issue(user.id, 'invite');
    await this.mailer.send(
      inviteEmail({
        to: user.email,
        fullName: user.fullName,
        link: `${this.config.APP_URL}/accept-invite?token=${token}`,
      }),
    );
    await this.events.record({
      type: 'user.invited',
      actorId: actor.id,
      subjectId: user.id,
      details: { roles },
    });
    return toUserView(user);
  }

  async setRoles(actor: AuthUser, id: string, requested: Role[]) {
    // Nobody changes their own roles: no self-escalation, and an admin can't lock themselves out.
    if (actor.id === id)
      throw new ForbiddenException('You cannot change your own roles');
    const user = await this.require(id);
    const roles = unique(requested);
    assertNoConflict(roles);
    await this.users.replaceRoles(id, roles, actor.id);
    await this.events.record({
      type: 'user.roles_changed',
      actorId: actor.id,
      subjectId: id,
      details: { from: user.roles, to: roles },
    });
    return toUserView({ ...user, roles });
  }

  async block(actor: AuthUser, id: string, dto: BlockUserDto) {
    if (actor.id === id)
      throw new ForbiddenException('You cannot block yourself');
    const user = await this.require(id);
    if (user.status === 'blocked')
      throw new ConflictException('The user is already blocked');
    await this.users.update(id, {
      status: 'blocked',
      blockedReason: dto.reason,
      blockedAt: new Date(),
    });
    await this.tokens.revokeAllForUser(id);
    await this.events.record({
      type: 'user.blocked',
      actorId: actor.id,
      subjectId: id,
      details: { reason: dto.reason },
    });
    return toUserView({
      ...user,
      status: 'blocked',
      blockedReason: dto.reason,
    });
  }

  async unblock(actor: AuthUser, id: string) {
    const user = await this.require(id);
    if (user.status !== 'blocked')
      throw new ConflictException('The user is not blocked');
    const status = user.emailVerifiedAt ? 'active' : 'pending_verification';
    await this.users.update(id, {
      status,
      blockedReason: null,
      blockedAt: null,
      failedLoginCount: 0,
      lockedUntil: null,
    });
    await this.events.record({
      type: 'user.unblocked',
      actorId: actor.id,
      subjectId: id,
    });
    return toUserView({ ...user, status, blockedReason: null });
  }

  private async require(id: string): Promise<UserWithRoles> {
    const user = await this.users.findById(id);
    if (!user) throw new NotFoundException('User not found');
    return user;
  }
}

function unique(roles: Role[]): Role[] {
  return [...new Set(roles)];
}

function assertNoConflict(roles: Role[]): void {
  const conflict = findRoleConflict(roles);
  if (conflict) {
    throw new BadRequestException(
      `Roles ${conflict[0]} and ${conflict[1]} cannot be held by the same person (separation of duties)`,
    );
  }
}
