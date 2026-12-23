/**
 * Program lifecycle. The status is what the operator decides; the dates are what the calendar
 * decides. Both must allow it before a report can be submitted (FR-05 AC2).
 *
 *   draft ──publish──▶ active ◀──resume── paused
 *                        │  └───pause───▶   │
 *                        └──close──▶ closed ◀┘
 *
 * The string values are stored in the database, so never rename them.
 */
export const PROGRAM_STATUSES = [
  'draft',
  'active',
  'paused',
  'closed',
] as const;
export type ProgramStatus = (typeof PROGRAM_STATUSES)[number];

export const PROGRAM_TRANSITIONS: Readonly<
  Record<ProgramStatus, readonly ProgramStatus[]>
> = {
  draft: ['active'],
  active: ['paused', 'closed'],
  paused: ['active', 'closed'],
  closed: [],
};

export function canTransition(from: ProgramStatus, to: ProgramStatus): boolean {
  return PROGRAM_TRANSITIONS[from].includes(to);
}

export interface ProgramWindow {
  startsAt: Date;
  /** null = open-ended. */
  endsAt: Date | null;
}

export type IntakeDecision =
  | { open: true }
  | { open: false; reason: 'not_active' | 'not_started' | 'ended' };

/**
 * Whether the program accepts reports at `now`: status active and startsAt ≤ now < endsAt.
 * The end is exclusive, so a program ending at 2027-01-01T00:00Z takes reports until
 * 23:59:59.999 the day before.
 */
export function canReceiveReports(
  status: ProgramStatus,
  window: ProgramWindow,
  now: Date,
): IntakeDecision {
  if (status !== 'active') return { open: false, reason: 'not_active' };
  if (now.getTime() < window.startsAt.getTime())
    return { open: false, reason: 'not_started' };
  if (window.endsAt && now.getTime() >= window.endsAt.getTime())
    return { open: false, reason: 'ended' };
  return { open: true };
}
