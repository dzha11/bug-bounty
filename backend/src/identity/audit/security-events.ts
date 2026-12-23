import { Injectable } from '@nestjs/common';
import { AuditLog } from '../../audit/audit-log.service.js';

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
 * Records security events of the identity module (FR-29: logins and every account decision)
 * in the hash-chained audit log (src/audit). The subject of these events is always a user.
 *
 * The write is awaited: if the audit log can't be written, the request fails instead of
 * going ahead unrecorded.
 */
@Injectable()
export class SecurityEvents {
  constructor(private readonly audit: AuditLog) {}

  async record(event: SecurityEvent): Promise<void> {
    await this.audit.append({
      action: event.type,
      actorId: event.actorId ?? null,
      subjectType: event.subjectId ? 'user' : null,
      subjectId: event.subjectId ?? null,
      ip: event.ip ?? null,
      details: event.details ?? null,
    });
  }
}
