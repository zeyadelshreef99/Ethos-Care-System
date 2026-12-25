import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

/** المراحل المسموح الانتقال منها لكل إجراء (حماية تسلسل دورة حياة الحالة) */
// FIELD_VERIFICATION لم تعد مرحلة في المسار؛ تبقى مصدرًا للحالات القديمة فقط
const TRANSITION_SOURCES: Record<string, string[]> = {
  review: ['DRAFT'],
  approve: ['REVIEW', 'FIELD_VERIFICATION'],
  reject: ['REVIEW', 'FIELD_VERIFICATION'],
  execute: ['APPROVED'],
  complete: ['EXECUTION'],
  return_to_draft: [
    'REVIEW',
    'FIELD_VERIFICATION',
    'APPROVED',
    'EXECUTION',
    'REJECTED',
  ],
};

// قرارات الباحث التي تُرفع للمدير؛ «استكمال الأوراق» يبقى عند الباحث
export const ESCALATED_OPINIONS = ['موافقة', 'رفض'];

export const opinionOf = (formData: unknown): string | undefined => {
  const support = (formData as { support?: { specialistOpinion?: unknown } })
    ?.support;
  return typeof support?.specialistOpinion === 'string'
    ? support.specialistOpinion
    : undefined;
};
import { PrismaService } from '../prisma/prisma.service';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { CreateCaseDto } from './dto/create-case.dto';
import { UpdateCaseDto } from './dto/update-case.dto';

/** بيانات رب الأسرة كما تصل من استمارة الحالة (formData.person) */
interface CaseFormPerson {
  fullName?: string;
  nationalId?: string;
  mobile?: string;
  socialStatus?: string;
  job?: string;
  monthlyIncome?: string;
  center?: string;
  village?: string;
  educationState?: string;
  detailedAddress?: string;
}

/** بيانات فرد الأسرة كما تصل من الاستمارة (formData.family.members) */
interface CaseFormMember {
  name?: string;
  relation?: string;
  age?: string;
  education?: string;
  nationalId?: string;
  gender?: string;
  mobile?: string;
  job?: string;
  monthlyIncome?: string;
  classification?: string;
  educationType?: string;
  educationStage?: string;
  schoolYear?: string;
}

/** حالة سجّلها متطوع من لينك نزولة */
export interface VisitCaseInput {
  submissionId: string;
  visitId: string;
  visitName: string;
  participantId: string;
  volunteerName: string;
  assignedToId: string | null;
  late: boolean;
  applicantName: string;
  nationalId?: string;
  caseType: string;
  priority?: string;
  location?: string;
  description?: string;
  formData: Record<string, unknown>;
}

const isUniqueClash = (error: unknown) =>
  (error as { code?: string } | null)?.code === 'P2002';

@Injectable()
export class CasesService {
  constructor(private prisma: PrismaService) {}

  private buildCreatePayload(
    payload: CreateCaseDto,
  ): Prisma.CaseUncheckedCreateInput {
    const { formData, ...rest } = payload;

    return {
      ...rest,
      ...(formData !== undefined
        ? { formData: formData as Prisma.InputJsonValue }
        : {}),
    };
  }

  private buildUpdatePayload(
    payload: UpdateCaseDto,
  ): Prisma.CaseUncheckedUpdateInput {
    const { formData, ...rest } = payload;

    return {
      ...rest,
      ...(formData !== undefined
        ? { formData: formData as Prisma.InputJsonValue }
        : {}),
    };
  }

  /** استخراج بيانات رب الأسرة وأفرادها من formData الخاص بالاستمارة */
  private extractFamilyForm(formData?: Record<string, unknown>) {
    const fd = (formData ?? {}) as {
      person?: CaseFormPerson;
      family?: { members?: CaseFormMember[] };
    };
    const person = fd.person ?? {};
    // members === null تعني أن الاستمارة لم ترسل قسم الأسرة إطلاقًا (لا نمسح الأفراد)
    const members =
      fd.family && Array.isArray(fd.family.members) ? fd.family.members : null;
    return { person, members };
  }

  private toMemberData(
    member: CaseFormMember,
  ): Omit<Prisma.FamilyMemberCreateManyInput, 'familyId'> {
    return {
      name: (member.name ?? '').trim() || 'بدون اسم',
      relation: member.relation || 'ابن/ة',
      age: member.age || null,
      education: member.education || null,
      nationalId: member.nationalId || null,
      gender: member.gender || null,
      mobile: member.mobile || null,
      job: member.job || null,
      monthlyIncome: member.monthlyIncome ? String(member.monthlyIncome) : null,
      classification: member.classification || null,
      educationType: member.educationType || null,
      educationStage: member.educationStage || null,
      schoolYear: member.schoolYear || null,
    };
  }

  /**
   * يضمن ربط كل حالة بأسرة:
   *  1) ربط صريح بـ familyId إن وُجد،
   *  2) وإلا البحث بالرقم القومي (منع التكرار)،
   *  3) وإلا إنشاء أسرة جديدة من بيانات رب الأسرة.
   */
  private async resolveFamilyId(
    tx: Prisma.TransactionClient,
    params: {
      applicantName?: string;
      nationalId?: string;
      explicitFamilyId?: string;
    },
    person: CaseFormPerson,
    members: CaseFormMember[] | null,
  ): Promise<string> {
    const explicitId = params.explicitFamilyId?.trim();
    const nationalId =
      (params.nationalId ?? person.nationalId ?? '').trim() || null;

    if (explicitId) {
      const existing = await tx.family.findUnique({
        where: { id: explicitId },
      });
      if (existing) {
        await this.syncFamily(tx, existing.id, person, members);
        return existing.id;
      }
    }

    if (nationalId) {
      const byNationalId = await tx.family.findUnique({
        where: { nationalId },
      });
      if (byNationalId) {
        await this.syncFamily(tx, byNationalId.id, person, members);
        return byNationalId.id;
      }
    }

    const created = await this.createFamily(
      tx,
      params.applicantName,
      nationalId,
      person,
      members,
    );
    return created.id;
  }

  private createFamily(
    tx: Prisma.TransactionClient,
    applicantName: string | undefined,
    nationalId: string | null,
    person: CaseFormPerson,
    members: CaseFormMember[] | null,
  ) {
    const validMembers = (members ?? []).filter((m) => (m.name ?? '').trim());
    return tx.family.create({
      data: {
        headName: (applicantName ?? person.fullName ?? '').trim() || 'بدون اسم',
        nationalId,
        phone: person.mobile || null,
        socialStatus: person.socialStatus || undefined,
        job: person.job || null,
        income: person.monthlyIncome ? String(person.monthlyIncome) : null,
        city: person.center || undefined,
        village: person.village || null,
        education: person.educationState || null,
        addressDetails: person.detailedAddress || null,
        address: person.detailedAddress || null,
        lastVisit: new Date(),
        membersCount: validMembers.length + 1,
        familyMembers: validMembers.length
          ? { create: validMembers.map((m) => this.toMemberData(m)) }
          : undefined,
      },
    });
  }

  /**
   * تحديث ملف الأسرة من بيانات الاستمارة (الأسرة هي المصدر الوحيد للأفراد).
   * لا نمسح قيم رأس الأسرة الموجودة بقيم فارغة، ونستبدل الأفراد فقط عند
   * إرسال قسم الأسرة في الاستمارة.
   */
  private async syncFamily(
    tx: Prisma.TransactionClient,
    familyId: string,
    person: CaseFormPerson,
    members: CaseFormMember[] | null,
  ): Promise<void> {
    const headData: Prisma.FamilyUpdateInput = { lastVisit: new Date() };
    const setIfPresent = (key: string, value?: string | null) => {
      if (
        value !== undefined &&
        value !== null &&
        String(value).trim() !== ''
      ) {
        (headData as Record<string, unknown>)[key] = value;
      }
    };
    // كل حقل تقرؤه الاستمارة من ملف الأسرة يُكتب إليه عند الحفظ — وإلا رجع
    // التصحيح المكتوب في الاستمارة إلى القيمة القديمة عند إعادة الفتح.
    setIfPresent('headName', person.fullName?.trim());
    setIfPresent('phone', person.mobile);
    setIfPresent('job', person.job);
    setIfPresent(
      'income',
      person.monthlyIncome ? String(person.monthlyIncome) : undefined,
    );
    setIfPresent('city', person.center);
    setIfPresent('village', person.village);
    setIfPresent('education', person.educationState);
    setIfPresent('addressDetails', person.detailedAddress);

    // الرقم القومي المكتوب/المصحَّح في الاستمارة يُثبَّت على الملف حتى يعمل منع
    // التكرار — إلا لو كان مسجّلًا لأسرة أخرى (لا ننقله بصمت بين ملفّين).
    const nationalId = (person.nationalId ?? '').trim();
    if (nationalId) {
      const owner = await tx.family.findUnique({
        where: { nationalId },
        select: { id: true },
      });
      if (!owner) headData.nationalId = nationalId;
    }

    if (members !== null) {
      const validMembers = members.filter((m) => (m.name ?? '').trim());
      // لا نمسح أفراد الأسرة إلا عند إرسال أفراد فعليين — حتى لا تُمسح القائمة
      // بالخطأ عند حفظ حالة بلقطة قديمة فارغة من الأفراد.
      if (validMembers.length) {
        await tx.familyMember.deleteMany({ where: { familyId } });
        await tx.familyMember.createMany({
          data: validMembers.map((m) => ({
            ...this.toMemberData(m),
            familyId,
          })),
        });
        headData.membersCount = validMembers.length + 1;
      }
    }

    await tx.family.update({ where: { id: familyId }, data: headData });
  }

  /** الباحث الذي يسجّل/يعدّل/يرفع حالة غير مُسندة تصبح على اسمه (حِمل الموظفين) */
  private claimFor(
    user: AuthUser | undefined,
    currentAssigneeId?: string | null,
  ): { assignedToId?: string } {
    return user?.role === 'CASE_WORKER' && !currentAssigneeId
      ? { assignedToId: user.id }
      : {};
  }

  async create(createCaseDto: CreateCaseDto, user?: AuthUser) {
    const lifecycleStatus = 'DRAFT';
    const completenessStatus = createCaseDto.nationalId
      ? 'COMPLETE'
      : 'MISSING_NATIONAL_ID';
    const decisionStatus = 'PENDING_DECISION';
    const { person, members } = this.extractFamilyForm(createCaseDto.formData);

    // Atomic transaction — create case + record history together
    return this.prisma.$transaction(async (tx) => {
      // الأسرة هي المصدر الوحيد للحالة: لا حالة بدون ملف أسرة قائم
      const family = createCaseDto.familyId?.trim()
        ? await tx.family.findUnique({
            where: { id: createCaseDto.familyId.trim() },
          })
        : null;
      if (!family) {
        throw new BadRequestException(
          'الحالة لازم تتسجل على ملف أسرة. أنشئ ملف الأسرة أولًا ثم أضف الحالة من داخله.',
        );
      }
      await this.syncFamily(tx, family.id, person, members);
      const familyId = family.id;

      const newCase = await tx.case.create({
        data: {
          ...this.buildCreatePayload(createCaseDto),
          ...this.claimFor(user),
          familyId,
          lifecycleStatus,
          completenessStatus,
          decisionStatus,
        },
      });

      await tx.caseHistory.create({
        data: {
          caseId: newCase.id,
          toLifecycleStatus: lifecycleStatus,
          toDecisionStatus: decisionStatus,
          action: 'CREATED',
          performedById: user?.id,
        },
      });

      return newCase;
    });
  }

  /**
   * حالة من لينك نزولة. الأسرة المسجّلة من قبل تُربط بها الحالة دون أي تعديل
   * على ملفها، وما كتبه المتطوع مختلفًا عنها يُسجَّل للباحث في سجل الحالة.
   */
  async createFromVisit(input: VisitCaseInput): Promise<void> {
    try {
      await this.saveVisitCase(input);
    } catch (error) {
      // متطوعان سجّلا نفس الرقم القومي، أو نفس الحالة، في نفس اللحظة: المحاولة
      // الثانية تجد السجل الذي سبقها
      if (!isUniqueClash(error)) throw error;
      await this.saveVisitCase(input);
    }
  }

  private async saveVisitCase(input: VisitCaseInput): Promise<void> {
    const { person, members } = this.extractFamilyForm(input.formData);
    const nationalId = input.nationalId?.trim() || null;

    await this.prisma.$transaction(async (tx) => {
      const sent = await tx.case.findUnique({
        where: { submissionId: input.submissionId },
        select: { id: true },
      });
      if (sent) return;

      const existing = nationalId
        ? await tx.family.findUnique({ where: { nationalId } })
        : null;
      const family =
        existing ??
        (await this.createFamily(
          tx,
          input.applicantName,
          nationalId,
          { ...person, socialStatus: person.socialStatus || 'غير محدد' },
          members,
        ));

      const newCase = await tx.case.create({
        data: {
          applicantName: input.applicantName,
          nationalId,
          caseType: input.caseType,
          priority: input.priority,
          location: input.location,
          description: input.description,
          formData: input.formData as Prisma.InputJsonValue,
          familyId: family.id,
          assignedToId: input.assignedToId,
          lifecycleStatus: 'DRAFT',
          completenessStatus: nationalId ? 'COMPLETE' : 'MISSING_NATIONAL_ID',
          decisionStatus: 'PENDING_DECISION',
          visitId: input.visitId,
          visitParticipantId: input.participantId,
          submissionId: input.submissionId,
          visitLate: input.late,
          visitNewFamily: !existing,
        },
      });

      const notes = [
        `نزولة «${input.visitName}» — المتطوع: ${input.volunteerName}`,
      ];
      if (existing) {
        const written: Array<[string, string | undefined, string | null]> = [
          ['الاسم', input.applicantName, existing.headName],
          ['الموبايل', person.mobile, existing.phone],
          ['المركز', person.center, existing.city],
          ['القرية', person.village, existing.village],
          ['العنوان', person.detailedAddress, existing.addressDetails],
          ['العمل', person.job, existing.job],
          ['الدخل', person.monthlyIncome, existing.income],
        ];
        const differences = written
          .filter(
            ([, value, saved]) =>
              value?.trim() &&
              // الدخل يبدأ بصفر في الاستمارة، فليس معلومة كتبها المتطوع
              value.trim() !== '0' &&
              value.trim() !== (saved ?? '').trim(),
          )
          .map(([label, value]) => `${label}: ${value?.trim()}`);
        const names = (members ?? [])
          .map((member) => (member.name ?? '').trim())
          .filter(Boolean);
        if (names.length) differences.push(`الأفراد: ${names.join('، ')}`);
        notes.push(
          differences.length
            ? `الأسرة مسجلة من قبل ولم يتغير ملفها. المتطوع كتب: ${differences.join(' | ')}`
            : 'الأسرة مسجلة من قبل ولم يتغير ملفها',
        );
      }

      await tx.caseHistory.create({
        data: {
          caseId: newCase.id,
          toLifecycleStatus: 'DRAFT',
          toDecisionStatus: 'PENDING_DECISION',
          action: 'CREATED_FIELD_VISIT',
          reason: notes.join('. '),
        },
      });
    });
  }

  async getUrgentQueue() {
    return this.prisma.case.findMany({
      where: {
        priority: 'URGENT',
        lifecycleStatus: { notIn: ['COMPLETED'] },
      },
      include: { family: true },
    });
  }

  async getMissingNationalIdQueue() {
    return this.prisma.case.findMany({
      where: { completenessStatus: 'MISSING_NATIONAL_ID' },
      include: { family: true },
    });
  }

  async getUnderReviewQueue() {
    return this.prisma.case.findMany({
      where: {
        lifecycleStatus: {
          in: ['REVIEW', 'FIELD_VERIFICATION'],
        },
      },
      include: { family: true },
    });
  }

  async getAwaitingExecutionQueue() {
    return this.prisma.case.findMany({
      where: {
        lifecycleStatus: { in: ['APPROVED', 'EXECUTION'] },
      },
      include: { family: true },
    });
  }

  findAll(filters: { status?: string; type?: string; search?: string }) {
    const where: Prisma.CaseWhereInput = {};
    if (filters.status) where.lifecycleStatus = filters.status;
    if (filters.type) where.caseType = filters.type;
    if (filters.search) {
      const query = filters.search.trim();
      where.OR = [
        { applicantName: { contains: query, mode: 'insensitive' } },
        { nationalId: { contains: query, mode: 'insensitive' } },
      ];
    }
    return this.prisma.case.findMany({ where, include: { family: true } });
  }

  async findOne(id: string) {
    const foundCase = await this.prisma.case.findUnique({
      where: { id },
      include: {
        family: {
          include: {
            // الاستمارة تقرأ الأفراد من ملف الأسرة لا من لقطة الحالة
            familyMembers: true,
            cases: {
              orderBy: {
                createdAt: 'desc',
              },
            },
          },
        },
        history: {
          orderBy: { performedAt: 'desc' },
          include: {
            performedBy: { select: { id: true, name: true, role: true } },
          },
        },
        assignedTo: true,
      },
    });
    if (!foundCase) throw new NotFoundException('Case not found');
    return foundCase;
  }

  async update(id: string, updateCaseDto: UpdateCaseDto, user?: AuthUser) {
    const currentCase = await this.prisma.case.findUnique({
      where: { id },
      select: { familyId: true, assignedToId: true },
    });

    if (!currentCase) {
      throw new NotFoundException('Case not found');
    }

    const { person, members } = this.extractFamilyForm(updateCaseDto.formData);

    return this.prisma.$transaction(async (tx) => {
      // الحالة تبقى على أسرتها؛ الحالات القديمة غير المربوطة تُربط بالرقم القومي/إنشاء تلقائي
      let targetFamilyId: string | null = currentCase.familyId ?? null;

      if (targetFamilyId) {
        const existing = await tx.family.findUnique({
          where: { id: targetFamilyId },
        });
        if (existing) {
          await this.syncFamily(tx, existing.id, person, members);
        } else {
          targetFamilyId = null;
        }
      }

      if (!targetFamilyId) {
        // لا توجد أسرة بعد — نضمن الربط بالبحث بالرقم القومي أو الإنشاء التلقائي
        targetFamilyId = await this.resolveFamilyId(
          tx,
          {
            applicantName: updateCaseDto.applicantName,
            nationalId: updateCaseDto.nationalId,
            explicitFamilyId: undefined,
          },
          person,
          members,
        );
      }

      // إعادة حساب حالة استيفاء الملف عند تغيّر الرقم القومي (إن لم تُحدَّد صراحةً)
      const recomputedCompleteness =
        updateCaseDto.completenessStatus === undefined &&
        updateCaseDto.nationalId !== undefined
          ? updateCaseDto.nationalId.trim()
            ? 'COMPLETE'
            : 'MISSING_NATIONAL_ID'
          : undefined;

      const updatedCase = await tx.case.update({
        where: { id },
        data: {
          ...this.buildUpdatePayload(updateCaseDto),
          ...this.claimFor(user, currentCase.assignedToId),
          familyId: targetFamilyId,
          // التعديل نشاط على الحالة — حتى لا تُعدّ «متوقفة» وهي تُحدَّث
          lastActionAt: new Date(),
          ...(recomputedCompleteness
            ? { completenessStatus: recomputedCompleteness }
            : {}),
        },
      });

      return updatedCase;
    });
  }

  async remove(id: string) {
    return this.prisma.case.delete({ where: { id } });
  }

  async transition(
    id: string,
    toLifecycle: string,
    toDecision: string,
    action: string,
    reason?: string,
    user?: AuthUser,
  ) {
    const currentCase = await this.findOne(id);

    // التحقق من صحة الانتقال بحسب المرحلة الحالية
    const allowedFrom = TRANSITION_SOURCES[action];
    if (allowedFrom && !allowedFrom.includes(currentCase.lifecycleStatus)) {
      throw new BadRequestException(
        'لا يمكن تنفيذ هذا الإجراء من المرحلة الحالية للحالة.',
      );
    }

    if (
      action === 'review' &&
      !ESCALATED_OPINIONS.includes(opinionOf(currentCase.formData) ?? '')
    ) {
      throw new BadRequestException(
        'اختر قرار الباحث «موافقة» أو «رفض» قبل الرفع للمدير. «استكمال الأوراق» يبقى عند الباحث.',
      );
    }

    // Atomic transaction — update case + record history together
    const [updatedCase] = await this.prisma.$transaction([
      this.prisma.case.update({
        where: { id },
        data: {
          lifecycleStatus: toLifecycle,
          decisionStatus: toDecision,
          lastActionAt: new Date(),
          ...(action === 'review'
            ? this.claimFor(user, currentCase.assignedToId)
            : {}),
        },
      }),
      this.prisma.caseHistory.create({
        data: {
          caseId: id,
          fromLifecycleStatus: currentCase.lifecycleStatus,
          toLifecycleStatus: toLifecycle,
          fromDecisionStatus: currentCase.decisionStatus,
          toDecisionStatus: toDecision,
          action,
          reason,
          performedById: user?.id,
        },
      }),
    ]);

    return updatedCase;
  }

  async getHistory(id: string) {
    return this.prisma.caseHistory.findMany({
      where: { caseId: id },
      orderBy: { performedAt: 'desc' },
      include: {
        performedBy: {
          select: {
            id: true,
            name: true,
            role: true,
          },
        },
      },
    });
  }
}
