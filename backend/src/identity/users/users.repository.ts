import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, eq, inArray, sql } from 'drizzle-orm';
import { DB, type Database } from '../../database/database.module.js';
import {
  userRoles,
  users,
  type NewUserRow,
  type UserRow,
} from '../../database/schema/index.js';
import type { Role } from '../domain/roles.js';

export type UserWithRoles = UserRow & { roles: Role[] };

/** Database access for users and their roles. No business rules here. */
@Injectable()
export class UsersRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async findByEmail(email: string): Promise<UserWithRoles | null> {
    const [user] = await this.db
      .select()
      .from(users)
      .where(eq(users.email, email.toLowerCase()));
    return user ? this.withRoles(user) : null;
  }

  async findById(id: string): Promise<UserWithRoles | null> {
    const [user] = await this.db.select().from(users).where(eq(users.id, id));
    return user ? this.withRoles(user) : null;
  }

  async existsByEmailOrIin(
    email: string,
    iin: string | null,
  ): Promise<boolean> {
    const condition = iin
      ? sql`${users.email} = ${email.toLowerCase()} or ${users.iin} = ${iin}`
      : eq(users.email, email.toLowerCase());
    const [row] = await this.db
      .select({ n: count() })
      .from(users)
      .where(condition);
    return (row?.n ?? 0) > 0;
  }

  /** Creates the user and its roles in one transaction. */
  async create(
    data: NewUserRow,
    roles: Role[],
    grantedBy: string | null = null,
  ): Promise<UserWithRoles> {
    return this.db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({ ...data, email: data.email.toLowerCase() })
        .returning();
      if (roles.length > 0) {
        await tx
          .insert(userRoles)
          .values(roles.map((role) => ({ userId: user.id, role, grantedBy })));
      }
      return { ...user, roles: [...roles] };
    });
  }

  async update(id: string, data: Partial<NewUserRow>): Promise<void> {
    await this.db.update(users).set(data).where(eq(users.id, id));
  }

  /**
   * Counts a failed login attempt atomically and locks the account when the limit is hit,
   * so parallel requests can't get more attempts than allowed.
   */
  async registerFailedLogin(
    id: string,
    maxAttempts: number,
    lockMinutes: number,
  ): Promise<{ locked: boolean }> {
    const [row] = await this.db
      .update(users)
      .set({
        failedLoginCount: sql`case when ${users.failedLoginCount} + 1 >= ${maxAttempts} then 0 else ${users.failedLoginCount} + 1 end`,
        lockedUntil: sql`case when ${users.failedLoginCount} + 1 >= ${maxAttempts} then now() + make_interval(mins => ${lockMinutes}) else ${users.lockedUntil} end`,
      })
      .where(eq(users.id, id))
      .returning({ lockedUntil: users.lockedUntil });
    return { locked: !!row?.lockedUntil && row.lockedUntil > new Date() };
  }

  async resetFailedLogins(id: string): Promise<void> {
    await this.db
      .update(users)
      .set({ failedLoginCount: 0, lockedUntil: null })
      .where(eq(users.id, id));
  }

  /**
   * Stores the time step of an accepted TOTP code, only if it is newer than the last one.
   * Returns false if another request already used this or a later code (replay).
   */
  async claimTotpTimeStep(id: string, timeStep: number): Promise<boolean> {
    const rows = await this.db
      .update(users)
      .set({ totpLastTimeStep: timeStep })
      .where(
        and(
          eq(users.id, id),
          sql`(${users.totpLastTimeStep} is null or ${users.totpLastTimeStep} < ${timeStep})`,
        ),
      )
      .returning({ id: users.id });
    return rows.length === 1;
  }

  async replaceRoles(
    id: string,
    roles: Role[],
    grantedBy: string,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.delete(userRoles).where(eq(userRoles.userId, id));
      if (roles.length > 0) {
        await tx
          .insert(userRoles)
          .values(roles.map((role) => ({ userId: id, role, grantedBy })));
      }
    });
  }

  async list(options: {
    limit: number;
    offset: number;
    role?: Role;
  }): Promise<{ items: UserWithRoles[]; total: number }> {
    const filter = options.role
      ? inArray(
          users.id,
          this.db
            .select({ id: userRoles.userId })
            .from(userRoles)
            .where(eq(userRoles.role, options.role)),
        )
      : undefined;
    const [rows, [totalRow]] = await Promise.all([
      this.db
        .select()
        .from(users)
        .where(filter)
        .orderBy(asc(users.createdAt), asc(users.id))
        .limit(options.limit)
        .offset(options.offset),
      this.db.select({ n: count() }).from(users).where(filter),
    ]);
    const roleRows = rows.length
      ? await this.db
          .select()
          .from(userRoles)
          .where(
            inArray(
              userRoles.userId,
              rows.map((r) => r.id),
            ),
          )
      : [];
    const items = rows.map((u) => ({
      ...u,
      roles: roleRows.filter((r) => r.userId === u.id).map((r) => r.role),
    }));
    return { items, total: totalRow?.n ?? 0 };
  }

  private async withRoles(user: UserRow): Promise<UserWithRoles> {
    const rows = await this.db
      .select({ role: userRoles.role })
      .from(userRoles)
      .where(eq(userRoles.userId, user.id));
    return { ...user, roles: rows.map((r) => r.role) };
  }
}
