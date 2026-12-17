import { contrast, inkOn, luminance, mix, readable } from '@server/lib/colour';
import { BLANK } from '@server/modules/signatures/content';
import type { SignatureData } from './types';

/*
 * The last step for every template. Templates write their neutral colours as names
 * ({{strong}}, {{paper}}…) and their sizes for 13px text; here those become the
 * person's own text colour, background and size.
 */

const THEME_PAPER = { light: '#ffffff', dark: '#18181b', auto: null } as const;

const isHex = (colour: string | null | undefined): colour is string => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(colour ?? '');

/** What the signature sits on. Null = whatever the reader's email app uses. */
const paperOf = (data: SignatureData): string | null => (isHex(data.backgroundColor) ? data.backgroundColor : THEME_PAPER[data.theme] ?? null);

const isDark = (paper: string | null): paper is string => !!paper && luminance(paper) < 0.18;

/** The brand colour as text: a shade lighter on a dark background, where it would disappear. */
function linkInk(data: SignatureData): string {
  const paper = paperOf(data);
  return isDark(paper) && isHex(data.primaryColor) ? readable(data.primaryColor, paper) : data.primaryColor;
}

/** The colour of the social icons, which are pictures and have to be made in it. */
export function iconInk(data: SignatureData): string {
  if (data.template === 'imagecard' || data.template === 'brandedcard') return data.barTextColor;
  return data.template === 'bold' ? '#ffffff' : linkInk(data);
}

/** White on a button, as people expect, unless it would be lost there. */
const onBrand = (colour: string) => (isHex(colour) && contrast('#ffffff', colour) < 3 ? inkOn(colour) : '#ffffff');

function palette(data: SignatureData): Record<string, string> {
  const paper = paperOf(data);
  const ink = isHex(data.textColor) ? data.textColor : isDark(paper) ? '#f4f4f5' : null;
  const under = paper ?? '#ffffff';
  const link = linkInk(data);
  const towards = (share: number) => mix(ink!, under, share);
  const words = ink
    ? { strong: ink, text: towards(0.9), soft: towards(0.85), quiet: towards(0.75), faint: towards(0.65), line: towards(0.18) }
    : { strong: '#111827', text: '#374151', soft: '#4b5563', quiet: '#6b7280', faint: '#9ca3af', line: '#e5e7eb' };
  // The accent colour is for what someone does and for the extra links. Without one these look like the rest.
  const accent = isHex(data.secondaryColor) && data.secondaryColor !== BLANK.secondaryColor ? readable(data.secondaryColor, under) : null;
  return { ...words, link, onBrand: onBrand(data.primaryColor), paper: under, accent: accent ?? link, role: accent ?? words.soft };
}

export const signatureWidth = (data: SignatureData) => data.imageCardWidth || 600;

export function finish(body: string, data: SignatureData): string {
  const paper = paperOf(data);
  // Room around the words, so they don't touch the edge of their own background.
  const inset = paper ? 16 : 0;
  const width = signatureWidth(data) + inset * 2;
  const signOff = data.signOff
    ? `<div style="font-family:${data.fontFamily};font-size:13px;color:{{strong}};margin-bottom:14px;">${data.signOff},</div>`
    : '';
  const colours = palette(data);
  const scale = parseInt(data.fontSize, 10) / 13;
  // A fixed width on the outer table: Outlook would stretch it across the whole email.
  return `<table cellpadding="0" cellspacing="0" border="0" width="${width}" ${paper ? `bgcolor="${paper}" ` : ''}style="width:100%;max-width:${width}px;border-collapse:collapse;${paper ? `background-color:${paper};` : ''}"><tr><td style="padding:${inset}px;">${signOff}${body}</td></tr></table>`
    .replace(/\{\{(\w+)\}\}/g, (whole, name: string) => colours[name] ?? whole)
    .replace(/font-size:(\d+)px/g, (_, size: string) => `font-size:${Math.max(8, Math.round(Number(size) * scale))}px`);
}
