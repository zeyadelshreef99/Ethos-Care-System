import { BadRequestException } from '@nestjs/common';

type Flat = Record<string, string | boolean>;
type Section = Record<string, unknown>;

export interface VolunteerForm extends Record<string, unknown> {
  family: Section & { linkedFamilyId: string };
  support: Section & {
    items?: Flat[];
    specialistName: string;
    specialistOpinion: string;
  };
}

const SECTIONS = [
  'person',
  'family',
  'housing',
  'possessions',
  'finance',
  'classification',
  'support',
];
const TEXT_LISTS = new Set([
  'person.attachments',
  'housing.roof',
  'housing.floor',
  'housing.entrance',
  'housing.walls',
  'housing.transport',
  'classification.tags',
]);
const ROW_LISTS = new Set([
  'family.members',
  'housing.rooms',
  'possessions.items',
  'support.items',
]);
const AMOUNTS = new Set(['finance.incomes', 'finance.expenses']);
const FLAGS = new Set(['selected', 'dataComplete', 'expensesExempted']);

const isObject = (value: unknown): value is Section =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isLeaf = (key: string, value: unknown) =>
  FLAGS.has(key) ? typeof value === 'boolean' : typeof value === 'string';
const isFlat = (value: unknown) =>
  isObject(value) && Object.entries(value).every(([k, v]) => isLeaf(k, v));

function isValid(path: string, key: string, value: unknown) {
  if (TEXT_LISTS.has(path)) {
    return Array.isArray(value) && value.every((v) => typeof v === 'string');
  }
  if (ROW_LISTS.has(path)) return Array.isArray(value) && value.every(isFlat);
  if (AMOUNTS.has(path)) return isFlat(value);
  return isLeaf(key, value);
}

/**
 * الاستمارة تأتي من لينك بلا حساب، والداش بورد وصفحات الحالة تقرأ شكلها مباشرة:
 * نرفض أي شكل غير متوقع حتى لا توقفها، ونشيل ما ليس من صلاحية المتطوع.
 */
export function cleanVolunteerForm(
  input: Record<string, unknown>,
): VolunteerForm {
  const form: Record<string, Section> = {};
  for (const name of SECTIONS) {
    const section = input[name];
    if (
      !isObject(section) ||
      !Object.entries(section).every(([key, value]) =>
        isValid(`${name}.${key}`, key, value),
      )
    ) {
      throw new BadRequestException('بيانات الاستمارة غير صحيحة');
    }
    form[name] = section;
  }

  return {
    ...form,
    family: { ...form.family, linkedFamilyId: '' },
    support: {
      ...form.support,
      specialistName: '',
      specialistOpinion: 'استكمال الأوراق',
    },
  };
}
