import { APPROVED_STAGES } from '../stats/form-stats';
import { endedAt } from './visit-rules';

export interface Volunteer {
  id: string;
  name: string;
  phone: string;
}

interface ReportCase {
  caseType: string;
  lifecycleStatus: string;
  priority: string;
  nationalId: string | null;
  visitLate: boolean;
  visitNewFamily: boolean;
  visitParticipantId: string | null;
  formData: unknown;
}

interface SupportShape {
  support?: {
    items?: { name?: string; selected?: boolean }[];
    disabilitySupportType?: string;
  };
}

const isApproved = (c: { lifecycleStatus: string }) =>
  APPROVED_STAGES.includes(c.lifecycleStatus);

/** أرقام النزولة وقت التسجيل؛ «المعتمد» فقط يتحرك مع قرارات المدير بعدها */
export function buildVisitReport(
  participants: { id: string; volunteer: Volunteer }[],
  cases: ReportCase[],
) {
  const count = (test: (c: ReportCase) => boolean) => cases.filter(test).length;

  const needs = new Map<string, number>();
  for (const c of cases) {
    const support = ((c.formData ?? {}) as SupportShape).support;
    const names = (support?.items ?? [])
      .filter((item) => item.selected && item.name)
      .map((item) => item.name as string);
    const disability = support?.disabilitySupportType?.trim();
    if (disability) names.push(disability);
    // نوع الدعم يكفي لو المتطوع لم يحدد بندًا تحته
    if (!names.length) {
      names.push(
        ...c.caseType
          .split(/[،,]/)
          .map((type) => type.trim())
          .filter(Boolean),
      );
    }
    for (const name of names) needs.set(name, (needs.get(name) ?? 0) + 1);
  }

  return {
    totals: {
      volunteers: participants.length,
      cases: cases.length,
      newFamilies: count((c) => c.visitNewFamily),
      urgent: count((c) => c.priority === 'URGENT'),
      missingNationalId: count((c) => !c.nationalId),
      late: count((c) => c.visitLate),
    },
    volunteers: participants
      .map(({ id, volunteer }) => {
        const own = cases.filter((c) => c.visitParticipantId === id);
        return {
          id: volunteer.id,
          name: volunteer.name,
          phone: volunteer.phone,
          cases: own.length,
          approved: own.filter(isApproved).length,
        };
      })
      .sort((a, b) => b.cases - a.cases),
    needs: [...needs]
      .map(([name, requested]) => ({ name, requested }))
      .sort((a, b) => b.requested - a.requested),
  };
}

/** إحصائيات المتطوعين عبر النزولات؛ «النشط» من سجّل حالة واحدة على الأقل */
export function buildVisitStats(
  visits: {
    endsAt: Date;
    closedAt: Date | null;
    participants: {
      volunteer: Volunteer;
      cases: { lifecycleStatus: string }[];
    }[];
  }[],
  now = new Date(),
) {
  const byVolunteer = new Map<
    string,
    Volunteer & { visits: number; cases: number; approved: number }
  >();
  for (const { volunteer, cases } of visits.flatMap((v) => v.participants)) {
    const row = byVolunteer.get(volunteer.id) ?? {
      id: volunteer.id,
      name: volunteer.name,
      phone: volunteer.phone,
      visits: 0,
      cases: 0,
      approved: 0,
    };
    row.visits++;
    row.cases += cases.length;
    row.approved += cases.filter(isApproved).length;
    byVolunteer.set(volunteer.id, row);
  }
  const volunteers = [...byVolunteer.values()].sort(
    (a, b) => b.cases - a.cases,
  );
  const sum = (key: 'cases' | 'approved') =>
    volunteers.reduce((total, v) => total + v[key], 0);

  return {
    visits: visits.length,
    openVisits: visits.filter((v) => !endedAt(v, now)).length,
    activeVolunteers: volunteers.filter((v) => v.cases > 0).length,
    cases: sum('cases'),
    approved: sum('approved'),
    volunteers,
  };
}
