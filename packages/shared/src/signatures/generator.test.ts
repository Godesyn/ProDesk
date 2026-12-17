import { describe, expect, it } from 'vitest';
import { TEMPLATE_IDS } from '@server/modules/signatures/content';
import { DEFAULT_SIGNATURE, generateSignatureHtml, generateSignatureHtmlForExport, iconInk, type SignatureData } from './index';

const draw = (over: Partial<SignatureData>) => generateSignatureHtml({ ...DEFAULT_SIGNATURE, ...over });
const tracking = { redirectorBase: 'https://go.example.com', brandId: 'b1', memberId: 'm1' };

describe.each(TEMPLATE_IDS)('%s', (template) => {
  it('shows the person, with nothing left unfinished', () => {
    const html = draw({ template, signOff: 'Cheers', customCta: 'Book a table', customCtaUrl: 'harbour.example', reviewUrl: 'https://g.example/r', disclaimer: 'Small print' });
    for (const words of ['Alex Johnson', 'Acme Corporation', 'alex@acmecorp.com', 'Cheers,', 'Book a table', 'Review us on Google', 'Small print']) expect(html).toContain(words);
    expect(html).not.toMatch(/\{\{|undefined|null|NaN/);
  });

  it('can’t be broken out of by what someone types', () => {
    const nasty = '"><img src=x onerror=alert(1)>';
    const html = draw({
      template, fullName: nasty, jobTitle: nasty, department: nasty, company: nasty, email: nasty, phone: nasty, mobile: nasty, website: nasty,
      address: nasty, linkedin: nasty, customCta: nasty, customCtaUrl: nasty, disclaimer: nasty, signOff: nasty, brandTagline: nasty,
      photoUrl: nasty, showPhoto: true, logoUrl: nasty, showLogo: true, bannerUrl: nasty, bannerLinkUrl: nasty, showBanner: true,
      poweredByLabel: nasty, poweredByLogoUrl: nasty, primaryColor: nasty, barColor: nasty, barTextColor: nasty, fontFamily: nasty, bookingUrl: nasty,
    });
    expect(html).not.toContain('<img src=x');
  });

  it('shows its banner once', () => {
    const html = draw({ template, showBanner: true, bannerUrl: 'https://cdn.example/banner.png' });
    expect(html.split('banner.png').length - 1).toBe(1);
  });
});

describe('colours, size and width', () => {
  it('uses the person’s own text colour and background', () => {
    const html = draw({ template: 'classic', textColor: '#123456', backgroundColor: '#fafafa' });
    expect(html).toContain('color:#123456');
    expect(html).toContain('bgcolor="#fafafa"');
    expect(html).not.toContain('#111827');
  });

  it('keeps links and icons readable on a dark background', () => {
    const data = { ...DEFAULT_SIGNATURE, template: 'classic', theme: 'dark', primaryColor: '#111827' } as const;
    expect(iconInk(data)).not.toBe('#111827');
    expect(generateSignatureHtml(data)).toContain(`color:${iconInk(data)}`);
  });

  it('uses the accent colour for the job title and the extra links', () => {
    for (const template of TEMPLATE_IDS) {
      expect(draw({ template, secondaryColor: '#0b7a4b', bookingUrl: 'book.example.com' }), template).toContain('color:#0b7a4b');
    }
  });

  it('makes everything larger or smaller together', () => {
    expect(draw({ template: 'classic', fontSize: '13px' })).toContain('font-size:18px');
    expect(draw({ template: 'classic', fontSize: '15px' })).toContain('font-size:21px');
  });

  it('never lets a banner be wider than the signature', () => {
    expect(draw({ template: 'classic', imageCardWidth: 400, showBanner: true, bannerUrl: 'https://cdn.example/b.png', bannerWidth: 600 })).toContain('width="400" alt="Banner"');
  });
});

describe('in an email', () => {
  const html = generateSignatureHtmlForExport(
    { ...DEFAULT_SIGNATURE, template: 'classic', instagram: 'instagram.com/acme', bookingUrl: 'https://book.example/a?b=1&c=2', showBanner: true, bannerUrl: 'https://go.example.com/b/m1', bannerLinkUrl: 'https://go.example.com/b/m1/go' },
    { instagram_0e0e0c: 'https://cdn.example/ig.png' },
    tracking,
  );

  it('sends every link through the redirector', () => {
    expect(html).toContain(`url=${encodeURIComponent('https://book.example/a?b=1&c=2')}`);
    expect(html).toContain('label=booking');
  });

  it('leaves the banner’s own address alone: it counts its own clicks', () => {
    expect(html).toContain('href="https://go.example.com/b/m1/go"');
  });

  it('writes the name of a network it has no picture for, so its link stays', () => {
    expect(html).toContain('ig.png');
    expect(html).not.toContain('title="LinkedIn"');
    expect(html).toMatch(/social_click[^"]*"[^>]*>LinkedIn<\/a>/);
    expect(html).not.toContain('svg+xml');
  });
});
