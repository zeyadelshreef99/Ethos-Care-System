import { BadRequestException } from '@nestjs/common';
import { cleanVolunteerForm } from './volunteer-form';

const validForm = () => ({
  person: { fullName: 'محمد علي', nationalId: '٢٩٠٠١٠١٢٢٠٠٠١١' },
  family: { linkedFamilyId: 'someone-else', members: [{ name: 'سارة' }] },
  housing: { rooms: [], roof: [] },
  possessions: { items: [] },
  finance: { incomes: {}, expenses: {} },
  classification: { tags: ['أيتام'], degree: 'حالة متوسطة' },
  support: {
    items: [{ name: 'لحوم', category: 'مواد غذائية', selected: true }],
    specialistName: 'متطوع',
    specialistOpinion: 'موافقة',
  },
});

describe('cleanVolunteerForm', () => {
  it('drops the family link and the researcher decision', () => {
    const form = cleanVolunteerForm(validForm());
    expect(form.family.linkedFamilyId).toBe('');
    expect(form.support.specialistName).toBe('');
    expect(form.support.specialistOpinion).toBe('استكمال الأوراق');
    expect(form.support.items).toHaveLength(1);
  });

  it.each([
    ['support items as a number', { support: { items: 5 } }],
    ['null support item', { support: { items: [null] } }],
    ['tags as text', { classification: { tags: 'x' } }],
    ['a tag that is an object', { classification: { tags: [{}] } }],
    ['missing person', { person: undefined }],
    ['person as text', { person: 'x' }],
    ['a name that is an object', { person: { fullName: {} } }],
    [
      'an item name that is an object',
      { support: { items: [{ name: {}, selected: true }] } },
    ],
    [
      'members as an object',
      { family: { linkedFamilyId: '', members: { a: 1 } } },
    ],
  ])('refuses %s', (_label, patch) => {
    expect(() => cleanVolunteerForm({ ...validForm(), ...patch })).toThrow(
      BadRequestException,
    );
  });
});
