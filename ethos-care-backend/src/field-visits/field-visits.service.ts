import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomBytes } from 'node:crypto';
import type { FieldVisit } from '@prisma/client';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { CasesService } from '../cases/cases.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateVisitDto, UpdateVisitDto } from './dto/visit.dto';
import { JoinVisitDto, SubmitVisitCaseDto } from './dto/volunteer.dto';
import { buildVisitReport, buildVisitStats } from './visit-report';
import {
  endedAt,
  latinDigits,
  normalizePhone,
  submissionVerdict,
} from './visit-rules';
import { cleanVolunteerForm } from './volunteer-form';

const CLOSED_MESSAGE =
  'النزولة اتقفلت. لو لسه محتاج تسجل، كلم مسؤول إدارة الحالة يمد الوقت.';

/** الباحث يرى نزولاته فقط؛ المدير يرى الكل */
const ownedBy = (user: AuthUser) =>
  user.role === 'CASE_WORKER' ? { createdById: user.id } : {};

const createdBy = { select: { id: true, name: true, role: true } } as const;

@Injectable()
export class FieldVisitsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cases: CasesService,
    private readonly jwt: JwtService,
  ) {}

  // ─── المسؤول ───────────────────────────────────────────────

  async list(user: AuthUser) {
    const visits = await this.prisma.fieldVisit.findMany({
      where: ownedBy(user),
      orderBy: { createdAt: 'desc' },
      include: {
        createdBy,
        _count: { select: { participants: true, cases: true } },
      },
    });
    return visits.map(({ _count, ...visit }) => ({
      ...this.toStaffVisit(visit),
      volunteers: _count.participants,
      cases: _count.cases,
    }));
  }

  async create(dto: CreateVisitDto, user: AuthUser) {
    const visit = await this.prisma.fieldVisit.create({
      data: {
        name: dto.name.trim(),
        place: dto.place?.trim() || null,
        endsAt: this.futureDate(dto.endsAt),
        token: randomBytes(24).toString('base64url'),
        createdById: user.id,
      },
      include: { createdBy },
    });
    return this.toStaffVisit(visit);
  }

  async update(id: string, dto: UpdateVisitDto, user: AuthUser) {
    await this.findOwned(id, user);
    const visit = await this.prisma.fieldVisit.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        place: dto.place === undefined ? undefined : dto.place.trim() || null,
        // مدّ الوقت يفتح النزولة من جديد لو كانت اتقفلت
        ...(dto.endsAt
          ? { endsAt: this.futureDate(dto.endsAt), closedAt: null }
          : {}),
      },
      include: { createdBy },
    });
    return this.toStaffVisit(visit);
  }

  async close(id: string, user: AuthUser) {
    const current = await this.findOwned(id, user);
    if (endedAt(current)) return this.toStaffVisit(current);
    const visit = await this.prisma.fieldVisit.update({
      where: { id },
      data: { closedAt: new Date() },
      include: { createdBy },
    });
    return this.toStaffVisit(visit);
  }

  async report(id: string, user: AuthUser) {
    const visit = await this.prisma.fieldVisit.findUnique({
      where: { id },
      include: {
        createdBy,
        participants: { include: { volunteer: true } },
        cases: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!visit || !this.canSee(visit, user)) {
      throw new NotFoundException('النزولة غير موجودة');
    }
    const { participants, cases, ...rest } = visit;
    const volunteerOf = new Map(
      participants.map((p) => [p.id, p.volunteer.name]),
    );

    return {
      visit: this.toStaffVisit(rest),
      ...buildVisitReport(participants, cases),
      cases: cases.map((c) => ({
        id: c.id,
        applicantName: c.applicantName,
        caseType: c.caseType,
        priority: c.priority,
        lifecycleStatus: c.lifecycleStatus,
        hasNationalId: Boolean(c.nationalId),
        late: c.visitLate,
        newFamily: c.visitNewFamily,
        volunteer: volunteerOf.get(c.visitParticipantId ?? '') ?? null,
        createdAt: c.createdAt,
      })),
    };
  }

  /** days = 0 يعني كل الفترات؛ الفترة تُحسب بتاريخ فتح النزولة */
  async stats(days: number, user: AuthUser) {
    const visits = await this.prisma.fieldVisit.findMany({
      where: {
        ...ownedBy(user),
        ...(days > 0
          ? { createdAt: { gte: new Date(Date.now() - days * 86_400_000) } }
          : {}),
      },
      select: {
        endsAt: true,
        closedAt: true,
        participants: {
          select: {
            volunteer: { select: { id: true, name: true, phone: true } },
            cases: { select: { lifecycleStatus: true } },
          },
        },
      },
    });
    return buildVisitStats(visits);
  }

  // ─── المتطوع (لينك بلا حساب): لا يرجع أي بيانات حالات أو أسر ──────

  async linkInfo(token: string) {
    const visit = await this.findByToken(token);
    return {
      name: visit.name,
      place: visit.place,
      endsAt: visit.endsAt,
      open: !endedAt(visit),
    };
  }

  async locations(token: string) {
    await this.findByToken(token);
    return this.prisma.location.findMany({
      select: { id: true, name: true, type: true, region: true, status: true },
    });
  }

  async join(token: string, dto: JoinVisitDto) {
    const visit = await this.findByToken(token);
    if (endedAt(visit)) throw new ForbiddenException(CLOSED_MESSAGE);
    const phone = normalizePhone(dto.phone);
    if (!phone) {
      throw new BadRequestException('اكتب رقم موبايل صحيح من 11 رقم');
    }

    // الاسم الأول المسجّل على الموبايل يبقى: اللينك بلا كلمة سر
    const volunteer = await this.prisma.visitVolunteer.upsert({
      where: { phone },
      create: { phone, name: dto.name.trim() },
      update: {},
    });
    const participant = await this.prisma.visitParticipant.upsert({
      where: {
        visitId_volunteerId: { visitId: visit.id, volunteerId: volunteer.id },
      },
      create: { visitId: visit.id, volunteerId: volunteer.id },
      update: {},
    });
    const session = await this.jwt.signAsync(
      { kind: 'visit', pid: participant.id },
      { expiresIn: '30d' },
    );
    return { session, sent: await this.sentBy(participant.id) };
  }

  async me(token: string, session: string | undefined) {
    const participant = await this.participantOf(token, session);
    return { sent: await this.sentBy(participant.id) };
  }

  async submit(
    token: string,
    session: string | undefined,
    dto: SubmitVisitCaseDto,
  ) {
    const { id, visit, volunteer } = await this.participantOf(token, session);
    const verdict = submissionVerdict(visit, new Date(dto.writtenAt));
    if (verdict === 'CLOSED') throw new ForbiddenException(CLOSED_MESSAGE);

    await this.cases.createFromVisit({
      submissionId: dto.submissionId,
      visitId: visit.id,
      visitName: visit.name,
      participantId: id,
      volunteerName: volunteer.name,
      // نزولة فتحها المدير: الحالات تبقى غير مُسندة حتى يستلمها باحث
      assignedToId:
        visit.createdBy?.role === 'CASE_WORKER' ? visit.createdBy.id : null,
      late: verdict === 'LATE',
      applicantName: dto.applicantName.trim(),
      nationalId: latinDigits(dto.nationalId ?? '').trim() || undefined,
      caseType: dto.caseType,
      priority: dto.priority,
      location: dto.location,
      description: dto.description,
      formData: cleanVolunteerForm(dto.formData),
    });
    return { sent: await this.sentBy(id) };
  }

  // ─── مساعدات ───────────────────────────────────────────────

  private sentBy(participantId: string) {
    return this.prisma.case.count({
      where: { visitParticipantId: participantId },
    });
  }

  private canSee(visit: { createdById: string | null }, user: AuthUser) {
    return user.role !== 'CASE_WORKER' || visit.createdById === user.id;
  }

  private async findOwned(id: string, user: AuthUser) {
    const visit = await this.prisma.fieldVisit.findUnique({
      where: { id },
      include: { createdBy },
    });
    if (!visit || !this.canSee(visit, user)) {
      throw new NotFoundException('النزولة غير موجودة');
    }
    return visit;
  }

  private async findByToken(token: string) {
    const visit = await this.prisma.fieldVisit.findUnique({ where: { token } });
    if (!visit) {
      throw new NotFoundException('اللينك غير صحيح. اطلبه من مسؤول النزولة.');
    }
    return visit;
  }

  private async participantOf(token: string, session: string | undefined) {
    const payload = await this.jwt
      .verifyAsync<{ kind?: string; pid?: string }>(session ?? '')
      .catch(() => null);
    const participant =
      payload?.kind === 'visit' && payload.pid
        ? await this.prisma.visitParticipant.findUnique({
            where: { id: payload.pid },
            include: { volunteer: true, visit: { include: { createdBy } } },
          })
        : null;
    if (!participant || participant.visit.token !== token) {
      throw new UnauthorizedException('اكتب اسمك وموبايلك من جديد');
    }
    return participant;
  }

  private futureDate(iso: string) {
    const date = new Date(iso);
    if (!(date.getTime() > Date.now())) {
      throw new BadRequestException('وقت الانتهاء لازم يكون بعد دلوقتي');
    }
    return date;
  }

  private toStaffVisit(
    visit: FieldVisit & { createdBy: { name: string } | null },
  ) {
    const end = endedAt(visit);
    return {
      id: visit.id,
      name: visit.name,
      place: visit.place,
      token: visit.token,
      createdAt: visit.createdAt,
      endsAt: visit.endsAt,
      endedAt: end,
      open: !end,
      createdBy: visit.createdBy?.name ?? null,
    };
  }
}
