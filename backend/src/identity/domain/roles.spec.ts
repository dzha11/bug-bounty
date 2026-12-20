import {
  hasAllPermissions,
  PERMISSIONS,
  permissionsFor,
  ROLE_PERMISSIONS,
} from './permissions.js';
import { findRoleConflict, isRole, ROLES } from './roles.js';

describe('roles and separation of duties', () => {
  it('knows the six platform roles', () => {
    expect(ROLES).toEqual([
      'researcher',
      'operator',
      'agency',
      'payment_committee',
      'appeal_committee',
      'admin',
    ]);
    expect(isRole('admin')).toBe(true);
    expect(isRole('root')).toBe(false);
  });

  it.each([
    [['agency', 'payment_committee']],
    [['agency', 'appeal_committee']],
    [['agency', 'operator']],
    [['operator', 'appeal_committee']],
    [['payment_committee', 'appeal_committee']],
    [['researcher', 'operator']],
    [['researcher', 'admin']],
  ] as const)('rejects the combination %j', (roles) => {
    expect(findRoleConflict(roles)).not.toBeNull();
  });

  it.each([
    [['researcher']],
    [['operator', 'admin']],
    [['payment_committee']],
    [['operator', 'payment_committee']],
  ] as const)('allows %j', (roles) => {
    expect(findRoleConflict(roles)).toBeNull();
  });
});

describe('permission matrix (FR-03)', () => {
  it('only uses permissions from the catalog', () => {
    for (const perms of Object.values(ROLE_PERMISSIONS)) {
      for (const p of perms) expect(PERMISSIONS).toContain(p);
    }
  });

  it('gives every role access to its own profile', () => {
    for (const role of ROLES)
      expect(permissionsFor([role]).has('profile:read:own')).toBe(true);
  });

  it('lets only the payment committee approve payments (FR-15 AC1)', () => {
    const allowed = ROLES.filter((r) =>
      hasAllPermissions([r], ['payments:approve']),
    );
    expect(allowed).toEqual(['payment_committee']);
  });

  it('lets only the appeal committee decide appeals (FR-18 AC2)', () => {
    const allowed = ROLES.filter((r) =>
      hasAllPermissions([r], ['appeals:decide']),
    );
    expect(allowed).toEqual(['appeal_committee']);
  });

  it('keeps the administrator out of the report workflow', () => {
    for (const p of [
      'reports:triage',
      'payments:approve',
      'appeals:decide',
      'reports:read:all',
    ] as const) {
      expect(hasAllPermissions(['admin'], [p])).toBe(false);
    }
  });

  it('never lets the agency see other agencies reports or all reports', () => {
    expect(hasAllPermissions(['agency'], ['reports:read:all'])).toBe(false);
  });

  it('requires all listed permissions, and denies an empty role list', () => {
    expect(hasAllPermissions(['admin'], ['users:read', 'users:create'])).toBe(
      true,
    );
    expect(
      hasAllPermissions(['admin'], ['users:read', 'payments:approve']),
    ).toBe(false);
    expect(hasAllPermissions([], ['profile:read:own'])).toBe(false);
  });

  it('combines permissions of several roles', () => {
    const perms = permissionsFor(['operator', 'admin']);
    expect(perms.has('reports:triage')).toBe(true);
    expect(perms.has('users:create')).toBe(true);
  });
});
