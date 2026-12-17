import { describe, expect, it } from 'vitest';
import { BLANK, brandContent, departmentContent, differences, personContent, splitContent, withoutPerson, type DepartmentLook } from './content.js';
import { readContent } from './content-schema.js';

const kit: DepartmentLook = {
  name: 'Harbour Café', website: 'harbour.example', primaryColor: '#0f766e', defaultTemplate: 'imagecard', disclaimer: 'Small print',
  design: { template: 'classic', customCta: 'Book', customCtaUrl: 'harbour.example/book', instagram: 'instagram.com/harbour' },
};
const person = { fullName: 'Ava Lin', jobTitle: 'Chef', email: 'ava@example.com', phone: '0400 000 000' };

describe('putting a signature together', () => {
  it('is the brand, then the department, then the person', () => {
    expect(brandContent(kit).template).toBe('imagecard');
    expect(departmentContent(kit)).toMatchObject({ template: 'classic', primaryColor: '#0f766e', customCta: 'Book' });
    expect(personContent(kit, person)).toMatchObject({ fullName: 'Ava Lin', template: 'classic', instagram: 'instagram.com/harbour' });
  });

  it('lets someone’s own links and look win', () => {
    const mine = personContent(kit, { ...person, instagram: 'instagram.com/ava', design: { template: 'minimal' } });
    expect(mine).toMatchObject({ instagram: 'instagram.com/ava', template: 'minimal', customCta: 'Book' });
  });
});

describe('taking a finished signature apart', () => {
  it('puts it back together the same', () => {
    const content = { ...BLANK, ...personContent(kit, person), linkedin: 'linkedin.com/in/ava', signOff: 'Cheers', customCta: '', customCtaUrl: '' };
    const { details, design } = splitContent(kit, content);
    expect({ ...BLANK, ...personContent(kit, { ...details, design }) }).toEqual(content);
  });

  it('keeps nothing that is simply the department’s, so it can still change there', () => {
    const { details, design } = splitContent(kit, personContent(kit, person));
    expect(design).toBeNull();
    expect(details).toMatchObject({ fullName: 'Ava Lin', instagram: null });
  });

  it('remembers a department link someone took out', () => {
    const { details, design } = splitContent(kit, { ...personContent(kit, person), instagram: '' });
    expect(details.instagram).toBeNull();
    expect(design).toEqual({ instagram: '' });
  });
});

describe('a design', () => {
  it('never carries one person’s details to the next', () => {
    expect(withoutPerson({ ...person, photoUrl: 'https://x.example/a.png', template: 'bold' })).toEqual({ template: 'bold' });
  });

  it('treats left out, empty and off as the same', () => {
    expect(differences({ signOff: '', showPhoto: false, template: 'bold' }, { template: 'bold' })).toBeNull();
    expect(differences({ signOff: '' }, { signOff: 'Best' })).toEqual({ signOff: '' });
  });
});

describe('reading a stored version', () => {
  it('keeps what it knows and drops the rest', () => {
    const stored = JSON.stringify({ fullName: 'Ava', template: 'nope', primaryColor: 'red"', logoUrl: 'data:image/png;base64,xx', extra: 1, customCtaUrl: 'javascript:alert(1)' });
    expect(readContent(stored)).toEqual({ fullName: 'Ava' });
    expect(readContent('not json')).toEqual({});
  });
});
