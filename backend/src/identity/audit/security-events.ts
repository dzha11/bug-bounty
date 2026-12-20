import { Injectable, Logger } from '@nestjs/common';

export type SecurityEventType =
  | 'user.registered'
  | 'user.email_verified'
  | 'user.invited'
  | 'user.invite_accepted'
  | 'user.roles_changed'
  | 'user.blocked'
  | 'user.unblocked'
  | 'auth.login_password_ok'
  | 'auth.login_failed'
  | 'auth.account_locked'
  | 'auth.login_succeeded'
  | 'auth.totp_enabled'
  | 'auth.recovery_code_used'
  | 'auth.refresh_reuse_detected'
  | 'auth.logout'
  | 'access.denied';

export interface SecurityEvent {
  type: SecurityEventType;
  actorId?: string | null;
  subjectId?: string | null;
  ip?: string | null;
  details?: Record<string, unknown>;
}

/**
 * Records security events (FR-29: login and every decision is logged).
 * For now this writes structured JSON log lines. Task T18 replaces this class with the
 * hash-chained, append-only audit log, without changes to the callers.
 */
@Injectable()
export class SecurityEvents {
  private readonly logger = new Logger('SecurityEvent');

  record(event: SecurityEvent): void {
    this.logger.log(JSON.stringify({ at: new Date().toISOString(), ...event }));
  }
}
