export const GRACE_MS = 24 * 3_600_000;

interface VisitTimes {
  endsAt: Date;
  closedAt: Date | null;
}

/** وقت انتهاء النزولة (يدويًا أو بانتهاء الوقت)، أو null لو ما زالت مفتوحة */
export function endedAt(visit: VisitTimes, now = new Date()): Date | null {
  const end =
    visit.closedAt && visit.closedAt < visit.endsAt
      ? visit.closedAt
      : visit.endsAt;
  return end <= now ? end : null;
}

/**
 * الحالة المكتوبة بدون نت قبل القفل تُقبل خلال 24 ساعة بعده.
 * writtenAt من ساعة موبايل المتطوع، ولا يُستخدم إلا بعد القفل.
 */
export function submissionVerdict(
  visit: VisitTimes,
  writtenAt: Date,
  now = new Date(),
): 'OK' | 'LATE' | 'CLOSED' {
  const end = endedAt(visit, now);
  if (!end) return 'OK';
  return writtenAt <= end && now.getTime() - end.getTime() <= GRACE_MS
    ? 'LATE'
    : 'CLOSED';
}

export const latinDigits = (value: string) =>
  value
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));

/** الموبايل المصري بصيغة واحدة 01xxxxxxxxx، أو null لو غير صحيح */
export function normalizePhone(raw: string): string | null {
  const phone = latinDigits(raw)
    .replace(/\D/g, '')
    .replace(/^(?:00)?20(?=1)/, '0');
  return /^01[0125]\d{8}$/.test(phone) ? phone : null;
}
