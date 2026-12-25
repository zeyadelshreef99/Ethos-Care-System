import { NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service';
import { PublicService } from './public.service';

describe('PublicService lookups', () => {
  const prisma = {
    case: { findFirst: jest.fn() },
    family: { findUnique: jest.fn() },
  };
  const service = new PublicService(prisma as unknown as PrismaService);
  const stored = {
    id: '0145827d-1111-4222-8333-444455556666',
    applicantName: 'سعاد حسن',
    caseType: 'دعم طبي',
    lifecycleStatus: 'APPROVED',
    decisionStatus: 'APPROVED',
    createdAt: new Date(),
    family: { headName: 'سعاد حسن', phone: '01055555555' },
  };

  beforeEach(() => jest.resetAllMocks());

  it('returns only the stage for a request number', async () => {
    prisma.case.findFirst.mockResolvedValue(stored);
    expect(await service.verifyRequest('0145827D')).toEqual({
      lifecycleStatus: 'APPROVED',
    });
  });

  it.each(['0', '0145827', '%', '________'])(
    'refuses a partial or invalid request number: %s',
    async (id) => {
      prisma.case.findFirst.mockResolvedValue(stored);
      await expect(service.verifyRequest(id)).rejects.toThrow(
        NotFoundException,
      );
      expect(prisma.case.findFirst).not.toHaveBeenCalled();
    },
  );

  it('returns only the latest stage for a national ID', async () => {
    prisma.family.findUnique.mockResolvedValue({
      headName: 'سعاد حسن',
      phone: '01055555555',
      cases: [stored],
    });
    expect(await service.verifyMember('28001012200022')).toEqual({
      lifecycleStatus: 'APPROVED',
    });
  });

  it('does not reveal a family that has no requests', async () => {
    prisma.family.findUnique.mockResolvedValue({ headName: 'س', cases: [] });
    await expect(service.verifyMember('28001012200022')).rejects.toThrow(
      NotFoundException,
    );
  });
});
