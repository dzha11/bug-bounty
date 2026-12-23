import {
  canReceiveReports,
  canTransition,
  PROGRAM_STATUSES,
} from './program-status.js';

describe('program lifecycle', () => {
  it('allows only the transitions of the diagram', () => {
    const allowed = PROGRAM_STATUSES.flatMap((from) =>
      PROGRAM_STATUSES.filter((to) => canTransition(from, to)).map(
        (to) => `${from}→${to}`,
      ),
    );
    expect(allowed).toEqual([
      'draft→active',
      'active→paused',
      'active→closed',
      'paused→active',
      'paused→closed',
    ]);
  });

  describe('accepting reports (FR-05 AC2)', () => {
    const window = {
      startsAt: new Date('2027-01-01T00:00:00Z'),
      endsAt: new Date('2027-07-01T00:00:00Z'),
    };

    it('is open for an active program inside its dates', () => {
      expect(
        canReceiveReports('active', window, new Date('2027-01-01T00:00:00Z')),
      ).toEqual({ open: true });
      expect(
        canReceiveReports(
          'active',
          window,
          new Date('2027-06-30T23:59:59.999Z'),
        ),
      ).toEqual({ open: true });
    });

    it('is closed before the start and from the end on', () => {
      expect(
        canReceiveReports('active', window, new Date('2026-12-31T23:59:59Z')),
      ).toEqual({
        open: false,
        reason: 'not_started',
      });
      expect(
        canReceiveReports('active', window, new Date('2027-07-01T00:00:00Z')),
      ).toEqual({
        open: false,
        reason: 'ended',
      });
    });

    it('is closed for a draft, paused or closed program, whatever the date', () => {
      for (const status of ['draft', 'paused', 'closed'] as const) {
        expect(
          canReceiveReports(status, window, new Date('2027-03-01Z')),
        ).toEqual({
          open: false,
          reason: 'not_active',
        });
      }
    });

    it('never ends when there is no end date', () => {
      expect(
        canReceiveReports(
          'active',
          { startsAt: window.startsAt, endsAt: null },
          new Date('2099-01-01Z'),
        ),
      ).toEqual({ open: true });
    });
  });
});
