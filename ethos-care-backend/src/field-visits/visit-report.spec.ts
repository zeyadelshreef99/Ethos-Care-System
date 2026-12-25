import { buildVisitReport, buildVisitStats } from './visit-report';

const ahmed = { id: 'v1', name: 'أحمد', phone: '01000000001' };
const mona = { id: 'v2', name: 'منى', phone: '01000000002' };
const omar = { id: 'v3', name: 'عمر', phone: '01000000003' };

const makeCase = (patch: Record<string, unknown> = {}) => ({
  id: 'c',
  applicantName: 'أسرة',
  caseType: 'مواد غذائية',
  lifecycleStatus: 'DRAFT',
  priority: 'NORMAL',
  nationalId: '29001012200011',
  visitLate: false,
  visitNewFamily: true,
  visitParticipantId: 'p1',
  createdAt: new Date('2026-12-25T12:00:00Z'),
  formData: {
    support: {
      items: [{ name: 'لحوم', category: 'مواد غذائية', selected: true }],
    },
  },
  ...patch,
});

describe('visit report', () => {
  it('summarises the visit', () => {
    const report = buildVisitReport(
      [
        { id: 'p1', volunteer: ahmed },
        { id: 'p2', volunteer: mona },
      ],
      [
        makeCase({ lifecycleStatus: 'APPROVED' }),
        makeCase({ priority: 'URGENT', nationalId: null, visitLate: true }),
        makeCase({
          visitNewFamily: false,
          lifecycleStatus: 'REJECTED',
          formData: {
            support: {
              items: [{ name: 'علاج', category: 'دعم طبي', selected: true }],
            },
          },
        }),
      ],
    );
    expect(report.totals).toEqual({
      volunteers: 2,
      cases: 3,
      newFamilies: 2,
      urgent: 1,
      missingNationalId: 1,
      late: 1,
    });
    expect(report.volunteers).toEqual([
      { ...ahmed, cases: 3, approved: 1 },
      { ...mona, cases: 0, approved: 0 },
    ]);
    // الاحتياج وقت النزولة ثابت: رفض الحالة بعدها لا يغيّر التقرير
    expect(report.needs).toEqual([
      { name: 'لحوم', requested: 2 },
      { name: 'علاج', requested: 1 },
    ]);
  });
});

it('counts the support type when no item was picked', () => {
  const { needs } = buildVisitReport(
    [],
    [
      makeCase({
        caseType: 'سقف، دعم طبي',
        formData: { support: { items: [] } },
      }),
    ],
  );
  expect(needs.map((n) => n.name)).toEqual(['سقف', 'دعم طبي']);
});

describe('visit stats', () => {
  it('adds up volunteers across visits; active means sent a case', () => {
    const now = new Date('2026-12-26T00:00:00Z');
    const past = new Date('2026-12-25T00:00:00Z');
    const future = new Date('2026-12-27T00:00:00Z');
    const p = (volunteer: typeof ahmed, ...stages: string[]) => ({
      volunteer,
      cases: stages.map((lifecycleStatus) => ({ lifecycleStatus })),
    });
    const stats = buildVisitStats(
      [
        {
          endsAt: past,
          closedAt: null,
          participants: [p(ahmed, 'COMPLETED', 'DRAFT'), p(omar)],
        },
        {
          endsAt: future,
          closedAt: null,
          participants: [p(ahmed, 'EXECUTION'), p(mona, 'REVIEW')],
        },
      ],
      now,
    );
    expect(stats).toEqual({
      visits: 2,
      openVisits: 1,
      activeVolunteers: 2,
      cases: 4,
      approved: 2,
      volunteers: [
        { ...ahmed, visits: 2, cases: 3, approved: 2 },
        { ...mona, visits: 1, cases: 1, approved: 0 },
        { ...omar, visits: 1, cases: 0, approved: 0 },
      ],
    });
  });
});
