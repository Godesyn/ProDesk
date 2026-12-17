import { describe, expect, it } from 'vitest';
import { contrastProblems, emailProblem, linksOf, problemsIn } from './checks.js';

describe('addresses people paste in', () => {
  it('says what is wrong with them', () => {
    expect(emailProblem('ava@harbour.example')).toBeNull();
    expect(emailProblem('leo@harbourcafe')).toMatch(/missing the end/);
    expect(emailProblem('leo')).toMatch(/isn’t an email/);
    expect(emailProblem('@harbour.example')).toMatch(/isn’t an email/);
    expect(emailProblem('a@b@c.example')).toMatch(/isn’t an email/);
  });
});

describe('before a signature is copied', () => {
  it('needs a name, an address and both halves of a button', () => {
    expect(problemsIn({ fullName: 'Ava', email: 'ava@harbour.example' })).toEqual({});
    expect(Object.keys(problemsIn({ customCta: 'Book', jobTitle: 'x'.repeat(41), phone: 'call me' }))).toEqual(['fullName', 'jobTitle', 'email', 'phone', 'customCtaUrl']);
  });

  it('checks every link that shows, by the name people know', () => {
    expect(linksOf({ website: 'harbour.example', instagram: 'https://instagram.com/h', bannerLinkUrl: 'hidden.example' })).toEqual([
      { field: 'website', name: 'Website', url: 'https://harbour.example' },
      { field: 'instagram', name: 'Instagram', url: 'https://instagram.com/h' },
    ]);
  });

  it('warns about colours that are hard to read', () => {
    expect(contrastProblems({ template: 'classic', textColor: '#c9c2d6', primaryColor: '#0f766e' })).toMatchObject([{ what: 'Text', paper: '#ffffff' }]);
    expect(contrastProblems({ template: 'imagecard', barColor: '#ffffff', barTextColor: '#eeeeee' })[0]?.what).toBe('Text on the card');
    expect(contrastProblems({ template: 'bold', primaryColor: '#fde047' })[0]?.what).toBe('White text');
  });
});
