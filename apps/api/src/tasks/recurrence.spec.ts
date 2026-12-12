import { occursOn, occurrencesBetween, RuleLike } from './recurrence';
const d = (s: string) => new Date(s + 'T00:00:00Z');
const base: RuleLike = { frequency: 'DAILY', interval: 1, daysOfWeek: [], dayOfMonth: null, startsOn: d('2026-01-01'), endsOn: null };
describe('recurrence', () => {
  it('daily every 2 days', () => {
    const r = { ...base, interval: 2 };
    expect(occurrencesBetween(r, d('2026-01-01'), d('2026-01-07')).map((x) => x.getUTCDate())).toEqual([1, 3, 5, 7]);
  });
  it('weekly Mon/Wed', () => {
    const r: RuleLike = { ...base, frequency: 'WEEKLY', daysOfWeek: [1, 3] };
    expect(occurrencesBetween(r, d('2026-01-05'), d('2026-01-11')).map((x) => x.getUTCDay())).toEqual([1, 3]);
  });
  it('biweekly skips alternate week', () => {
    const r: RuleLike = { ...base, frequency: 'WEEKLY', interval: 2, daysOfWeek: [1], startsOn: d('2026-01-05') };
    expect(occursOn(r, d('2026-01-12'))).toBe(false);
    expect(occursOn(r, d('2026-01-19'))).toBe(true);
  });
  it('monthly clamps day 31 to month end', () => {
    const r: RuleLike = { ...base, frequency: 'MONTHLY', dayOfMonth: 31, startsOn: d('2026-01-31') };
    expect(occursOn(r, d('2026-02-28'))).toBe(true);
    expect(occursOn(r, d('2026-02-27'))).toBe(false);
  });
  it('respects start and end', () => {
    const r = { ...base, endsOn: d('2026-01-03') };
    expect(occursOn(r, d('2025-12-31'))).toBe(false);
    expect(occursOn(r, d('2026-01-04'))).toBe(false);
  });
});
