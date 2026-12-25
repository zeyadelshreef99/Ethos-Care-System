import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { BadRequestException } from '@nestjs/common';
import { FieldVisitsService } from './field-visits.service';
import type { PrismaService } from '../prisma/prisma.service';
import type { CasesService } from '../cases/cases.service';
import type { JwtService } from '@nestjs/jwt';

const researcher = { id: 'u1', email: '', name: 'باحث', role: 'CASE_WORKER' };
const director = { id: 'u9', email: '', name: 'مدير', role: 'CEO' };
const hour = 3_600_000;

describe('FieldVisitsService', () => {
  const prisma = {
    fieldVisit: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      findMany: jest.fn(),
    },
    visitVolunteer: { upsert: jest.fn() },
    visitParticipant: { upsert: jest.fn(), findUnique: jest.fn() },
    case: { count: jest.fn() },
  };
  const cases = { createFromVisit: jest.fn() };
  const jwt = { signAsync: jest.fn(), verifyAsync: jest.fn() };
  const service = new FieldVisitsService(
    prisma as unknown as PrismaService,
    cases as unknown as CasesService,
    jwt as unknown as JwtService,
  );

  const visit = (patch: Record<string, unknown> = {}) => ({
    id: 'visit-1',
    name: 'نزولة',
    place: null,
    token: 't',
    endsAt: new Date(Date.now() + hour),
    closedAt: null,
    createdAt: new Date(),
    createdById: 'u1',
    createdBy: { id: 'u1', name: 'باحث', role: 'CASE_WORKER' },
    participants: [],
    cases: [],
    ...patch,
  });
  const dto = {
    submissionId: '3f1c1c56-6f0e-4b57-9d3f-0d9a4f0b7a11',
    writtenAt: new Date().toISOString(),
    applicantName: 'محمد',
    caseType: 'لحوم',
    formData: {
      person: {},
      family: { members: [] },
      housing: {},
      possessions: { items: [] },
      finance: {},
      classification: { tags: [] },
      support: { items: [] },
    },
  };
  const session = (visitPatch: Record<string, unknown> = {}) => {
    jwt.verifyAsync.mockResolvedValue({ kind: 'visit', pid: 'p1' });
    prisma.visitParticipant.findUnique.mockResolvedValue({
      id: 'p1',
      visitId: 'visit-1',
      volunteer: { name: 'أحمد' },
      visit: visit(visitPatch),
    });
  };

  beforeEach(() => jest.resetAllMocks());

  it("hides another researcher's visit but shows it to the director", async () => {
    prisma.fieldVisit.findUnique.mockResolvedValue(
      visit({ createdById: 'u2' }),
    );
    await expect(service.report('visit-1', researcher)).rejects.toThrow(
      NotFoundException,
    );
    await expect(service.report('visit-1', director)).resolves.toBeDefined();
  });

  it('refuses an end time in the past', async () => {
    await expect(
      service.create(
        { name: 'نزولة', endsAt: new Date(Date.now() - hour).toISOString() },
        researcher,
      ),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.fieldVisit.create).not.toHaveBeenCalled();
  });

  it('reopens a closed visit when its time is extended', async () => {
    prisma.fieldVisit.findUnique.mockResolvedValue(
      visit({ closedAt: new Date() }),
    );
    prisma.fieldVisit.update.mockResolvedValue(visit());
    const endsAt = new Date(Date.now() + 2 * hour);
    await service.update(
      'visit-1',
      { endsAt: endsAt.toISOString() },
      researcher,
    );
    const [call] = prisma.fieldVisit.update.mock.calls as [
      [{ data: Record<string, unknown> }],
    ];
    expect(call[0].data).toMatchObject({ endsAt, closedAt: null });
  });

  it('refuses joining a closed visit', async () => {
    prisma.fieldVisit.findUnique.mockResolvedValue(
      visit({ closedAt: new Date() }),
    );
    await expect(
      service.join('t', { name: 'أحمد', phone: '01012345678' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('gives a case to the researcher who opened the visit', async () => {
    session();
    await service.submit('t', 'jwt', dto);
    const [call] = cases.createFromVisit.mock.calls as [
      [Record<string, unknown>],
    ];
    expect(call[0]).toMatchObject({
      assignedToId: 'u1',
      late: false,
      participantId: 'p1',
    });
  });

  it('leaves the case unassigned when a director opened the visit', async () => {
    session({
      createdById: 'u9',
      createdBy: { id: 'u9', name: 'مدير', role: 'CEO' },
    });
    await service.submit('t', 'jwt', dto);
    const [call] = cases.createFromVisit.mock.calls as [
      [Record<string, unknown>],
    ];
    expect(call[0].assignedToId).toBeNull();
  });

  it('refuses a session used on another link, and staff tokens', async () => {
    session({ token: 'other' });
    await expect(service.submit('t', 'jwt', dto)).rejects.toThrow();
    session();
    jwt.verifyAsync.mockResolvedValue({ sub: 'u1', role: 'CEO' });
    await expect(service.submit('t', 'jwt', dto)).rejects.toThrow();
    expect(cases.createFromVisit).not.toHaveBeenCalled();
  });
});
