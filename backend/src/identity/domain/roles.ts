/**
 * Platform roles (requirements section 6.1).
 * The string values are stored in the database (enum user_role), so never rename them.
 */
export const ROLES = [
  'researcher', // R: tests approved systems, submits reports
  'operator', // O: triage, severity, retest
  'agency', // A: owns the systems, fixes vulnerabilities
  'payment_committee', // P: approves payouts
  'appeal_committee', // C: decides appeals
  'admin', // AD: manages staff accounts and roles
] as const;

export type Role = (typeof ROLES)[number];

export function isRole(value: unknown): value is Role {
  return (
    typeof value === 'string' && (ROLES as readonly string[]).includes(value)
  );
}

/**
 * Separation of duties. A person may hold several staff roles, but never two roles
 * from one of these pairs, because one would check or overrule the other:
 * - the agency must never approve its own payouts (FR-15 AC1) or decide appeals (FR-18 AC2);
 * - the appeal committee overrules operators and payment decisions, so it stays independent;
 * - a researcher must not also judge or pay reports (conflict of interest), so a researcher
 *   account can't hold any staff role.
 */
const CONFLICTS: ReadonlyArray<readonly [Role, Role]> = [
  ['agency', 'payment_committee'],
  ['agency', 'appeal_committee'],
  ['agency', 'operator'],
  ['operator', 'appeal_committee'],
  ['payment_committee', 'appeal_committee'],
];

export function findRoleConflict(roles: readonly Role[]): [Role, Role] | null {
  const set = new Set(roles);
  if (set.has('researcher') && set.size > 1) {
    const other = roles.find((r) => r !== 'researcher')!;
    return ['researcher', other];
  }
  for (const [a, b] of CONFLICTS) {
    if (set.has(a) && set.has(b)) return [a, b];
  }
  return null;
}
