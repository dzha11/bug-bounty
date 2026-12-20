import type { Role } from './roles.js';

/**
 * Permission catalog. Endpoints ask for permissions, never for roles, so the
 * role -> permission matrix below is the single place that decides who can do what.
 *
 * Naming: <resource>:<action>[:<scope>]. Scope "own" means the service must also check
 * ownership (own report, own agency's object): a permission alone never grants access
 * to another user's data (NFR-01, IDOR).
 */
export const PERMISSIONS = [
  // own account
  'profile:read:own',

  // user and role administration
  'users:read',
  'users:create',
  'users:roles:assign',
  'users:block',
  'researchers:read',
  'researchers:block',

  // programs (T16)
  'programs:manage',
  'safe-harbor:accept',

  // reports (T18, T23, T26)
  'reports:create',
  'reports:read:own',
  'reports:read:agency',
  'reports:read:all',
  'reports:triage',
  'reports:assess',
  'reports:retest',
  'reports:comment',
  'reports:note:internal',
  'remediation:manage:agency',

  // payments (T25)
  'payments:read',
  'payments:read:own',
  'payments:approve',

  // appeals (T36)
  'appeals:create:own',
  'appeals:read',
  'appeals:decide',

  // audit and analytics (T18, T27, T30)
  'audit:read',
  'audit:verify',
  'analytics:read',
  'analytics:read:agency',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

/** Role -> permission matrix. Anything not listed is denied. */
export const ROLE_PERMISSIONS: Readonly<Record<Role, readonly Permission[]>> = {
  researcher: [
    'profile:read:own',
    'safe-harbor:accept',
    'reports:create',
    'reports:read:own',
    'reports:comment',
    'payments:read:own',
    'appeals:create:own',
  ],
  operator: [
    'profile:read:own',
    'researchers:read',
    'researchers:block',
    'programs:manage',
    'reports:read:all',
    'reports:triage',
    'reports:assess',
    'reports:retest',
    'reports:comment',
    'reports:note:internal',
    'payments:read',
    'appeals:read',
    'analytics:read',
  ],
  agency: [
    'profile:read:own',
    'reports:read:agency',
    'reports:comment',
    'remediation:manage:agency',
    'analytics:read:agency',
  ],
  payment_committee: [
    'profile:read:own',
    'reports:read:all',
    'payments:read',
    'payments:approve',
  ],
  appeal_committee: [
    'profile:read:own',
    'reports:read:all',
    'appeals:read',
    'appeals:decide',
    'payments:read',
  ],
  // The administrator manages accounts and reads the audit log, but takes no part in the
  // report workflow (no triage, no payments, no appeals): separation of duties.
  admin: [
    'profile:read:own',
    'users:read',
    'users:create',
    'users:roles:assign',
    'users:block',
    'researchers:read',
    'researchers:block',
    'audit:read',
    'audit:verify',
  ],
};

export function permissionsFor(roles: readonly Role[]): Set<Permission> {
  return new Set(roles.flatMap((r) => ROLE_PERMISSIONS[r]));
}

export function hasAllPermissions(
  roles: readonly Role[],
  required: readonly Permission[],
): boolean {
  const granted = permissionsFor(roles);
  return required.every((p) => granted.has(p));
}
