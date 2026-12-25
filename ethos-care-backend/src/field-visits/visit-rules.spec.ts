import {
  endedAt,
  latinDigits,
  normalizePhone,
  submissionVerdict,
} from './visit-rules';

const at = (iso: string) => new Date(iso);
const HOUR = 3_600_000;
const visit = { endsAt: at('2026-12-25T16:00:00Z'), closedAt: null };
const closedEarly = { ...visit, closedAt: at('2026-12-25T14:00:00Z') };

describe('visit rules', () => {
  it('is open until its time runs out', () => {
    expect(endedAt(visit, at('2026-12-25T15:59:00Z'))).toBeNull();
    expect(endedAt(visit, at('2026-12-25T16:00:00Z'))).toEqual(visit.endsAt);
  });

  it('ends at the manual close when that comes first', () => {
    expect(endedAt(closedEarly, at('2026-12-25T18:00:00Z'))).toEqual(
      closedEarly.closedAt,
    );
  });

  it('accepts cases while open, whatever the phone clock says', () => {
    const now = at('2026-12-25T12:00:00Z');
    expect(submissionVerdict(visit, at('2030-01-01T00:00:00Z'), now)).toBe(
      'OK',
    );
  });

  it('accepts a case written before closing for 24 hours, as late', () => {
    const written = at('2026-12-25T13:00:00Z');
    const end = closedEarly.closedAt.getTime();
    expect(
      submissionVerdict(closedEarly, written, new Date(end + 24 * HOUR)),
    ).toBe('LATE');
    expect(
      submissionVerdict(closedEarly, written, new Date(end + 24 * HOUR + 1)),
    ).toBe('CLOSED');
  });

  it('refuses a case written after closing', () => {
    expect(
      submissionVerdict(
        closedEarly,
        at('2026-12-25T14:30:00Z'),
        at('2026-12-25T14:31:00Z'),
      ),
    ).toBe('CLOSED');
  });

  it('reads one mobile from its different spellings', () => {
    for (const raw of [
      '01012345678',
      '٠١٠١٢٣٤٥٦٧٨',
      '+20 101 234 5678',
      '0020-1012345678',
    ]) {
      expect(normalizePhone(raw)).toBe('01012345678');
    }
    expect(normalizePhone('123')).toBeNull();
    expect(normalizePhone('0221234567')).toBeNull();
  });

  it('converts Arabic digits', () => {
    expect(latinDigits('٢٩٠۱')).toBe('2901');
  });
});
