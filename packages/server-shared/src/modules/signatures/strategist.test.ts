import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DB } from '../../db/index.js';

const completeOnce = vi.fn<(opts: { prompt: string }) => Promise<string>>();
vi.mock('../ai/provider-config.js', () => ({ completeOnce }));
const { cleanDesign, designOptions, refineOption } = await import('./strategist.js');

const facts = {
  brandName: 'Harbour Café', departmentName: null, people: 5, jobTitles: ['Chef'], hasLogo: true, photos: 3,
  look: { primaryColor: '#0f766e', barColor: '#0f766e', barTextColor: '#ffffff', website: 'harbour.example', template: 'classic' as const },
  campaigns: [{ name: 'Spring menu', linkUrl: 'https://harbour.example/spring' }],
};
const asking = { db: {} as DB, brandId: 'b', userId: 'u' };
const answer = (value: unknown) => completeOnce.mockResolvedValue(`Here you go:\n\`\`\`json\n${JSON.stringify(value)}\n\`\`\``);
beforeEach(() => void completeOnce.mockReset());

describe('what the model may decide', () => {
  it('drops colours the brand doesn’t have and anything that isn’t a design', () => {
    const design = cleanDesign({ template: 'bold', primaryColor: '#ff00ff', fullName: 'Someone', photoUrl: 'https://x.example/a.png', disclaimer: 'Hi' }, facts, 'a brief');
    expect(design).toEqual({ template: 'bold' });
  });

  it('only links where the brand or the brief does', () => {
    const button = (customCtaUrl: string, brief = 'hiring') => cleanDesign({ customCta: 'Apply', customCtaUrl }, facts, brief);
    expect(button('https://made-up.example')).toEqual({});
    expect(button('https://www.harbour.example/')).toEqual({ customCta: 'Apply', customCtaUrl: 'harbour.example' });
    expect(button('https://jobs.example/chef', 'hiring, see jobs.example/chef.')).toEqual({ customCta: 'Apply', customCtaUrl: 'jobs.example/chef' });
  });

  it('keeps text on the card readable', () => {
    expect(cleanDesign({ barColor: '#ffffff' }, facts, '')).toEqual({ barColor: '#ffffff', barTextColor: '#111827' });
  });

  it('doesn’t give a photo card to people without photos', () => {
    expect(cleanDesign({ template: 'imagecard', showPhoto: true }, { ...facts, photos: 0 }, '')).toEqual({ template: 'brandedcard' });
  });
});

describe('asking it', () => {
  it('gives three options at most', async () => {
    answer({ options: Array.from({ length: 4 }, (_, i) => ({ title: `Option ${i}`, why: 'Because', design: { template: 'classic' } })) });
    expect(await designOptions(asking, facts, 'spring')).toMatchObject({ kind: 'options', options: [{ title: 'Option 0' }, {}, {}] });
  });

  it('passes on a question when the brief is too thin', async () => {
    answer({ question: 'Who is it for?', answers: ['Everyone', 'Kitchen'] });
    expect(await designOptions(asking, facts, 'nice')).toEqual({ kind: 'question', question: 'Who is it for?', answers: ['Everyone', 'Kitchen'] });
  });

  it('fails rather than show something broken', async () => {
    completeOnce.mockResolvedValue('Sorry, I can’t.');
    await expect(designOptions(asking, facts, 'spring')).rejects.toThrow();
  });

  it('lets a change bring a link of its own', async () => {
    answer({ options: [{ title: 'A', why: '', design: { template: 'classic', customCta: 'Gift cards', customCtaUrl: 'gift.example/cards' } }] });
    const option = { title: 'A', why: '', design: { template: 'classic' as const } };
    const changed = await refineOption(asking, facts, { brief: 'spring', option, change: 'add gift.example/cards' });
    expect(changed.design.customCtaUrl).toBe('gift.example/cards');
  });
});
