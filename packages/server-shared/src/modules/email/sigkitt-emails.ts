/** Emails about a brand's signatures. Pure: sending is signatures/steps.ts and signatures/announce.ts. */
import type { SignatureContent } from '../signatures/content.js';
import { appEmail, appUrl, callout, numberTiles, when, whole, type AppEmail, type EmailBrand } from './app-email.js';
import { deskButton, deskFacts, deskNote, deskText, escapeHtml } from './desk-template.js';

const VIOLET = '#7541b8';

/** What the three emails to the person wearing the signature are made from. */
export interface StepsEmail {
  brandName: string;
  /** Null for a brand's main design, which isn't worth naming. */
  departmentName: string | null;
  senderFirstName: string | null;
  signature: SignatureContent;
  url: string;
}

const toPerson = (to: StepsEmail, email: Omit<Parameters<typeof appEmail>[1], 'ink' | 'reason'>): AppEmail =>
  appEmail('sigkitt', { ...email, ink: VIOLET, reason: `Sent to you as part of the ${escapeHtml(to.brandName)} team.` });

/** Their name, title and contact details in the brand's own colour. Not the signature itself: that needs its full width. */
function card({ brandName, signature: s }: StepsEmail): string {
  const name = s.fullName ?? '';
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word[0]!.toUpperCase());
  const colour = /^#[0-9a-f]{6}$/i.test(s.primaryColor ?? '') ? s.primaryColor! : '#0a0a0a';
  const line = (parts: (string | undefined)[], style: string) => {
    const text = parts.filter(Boolean).map((p) => escapeHtml(p!));
    return text.length ? `<span style="display:block;${style}">${text.join(' &middot; ')}</span>` : '';
  };
  return `<table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin:0 0 24px;border:1px solid #e7e9e9;border-radius:12px;"><tr><td style="padding:18px 20px;"><table cellpadding="0" cellspacing="0" role="presentation"><tr><td width="48" height="48" align="center" style="background:${colour}1f;border-radius:24px;color:${colour};font-size:16px;font-weight:700;">${escapeHtml(
    (initials[0] ?? '') + (initials.length > 1 ? initials.at(-1) : ''),
  )}</td><td style="padding-left:14px;">${line([name], 'font-size:16px;line-height:22px;font-weight:600;color:#0a0a0a;')}${line(
    [s.jobTitle, s.company || brandName],
    'font-size:13px;line-height:20px;color:#4b4f4f;',
  )}${line(
    [s.phone || s.mobile, s.website?.replace(/^https?:\/\//, '').replace(/\/$/, '')],
    'font-size:13px;line-height:20px;color:#8a8f8f;',
  )}</td></tr></table></td></tr><tr><td height="4" style="height:4px;font-size:0;line-height:0;background:${colour};border-radius:0 0 12px 12px;">&nbsp;</td></tr></table>`;
}

const firstName = (to: StepsEmail) => to.signature.fullName?.trim().split(/\s+/)[0] ?? '';
const brandOf = (to: StepsEmail) => escapeHtml(to.brandName);
const senderOf = (to: StepsEmail, otherwise: string) => (to.senderFirstName ? escapeHtml(to.senderFirstName) : otherwise);

export function installStepsEmail(to: StepsEmail): AppEmail {
  const name = firstName(to);
  return toPerson(to, {
    subject: name ? `${name}, your email signature is ready` : 'Your email signature is ready',
    eyebrow: 'Your new signature',
    title: name ? `${escapeHtml(name)}, your email signature is ready` : 'Your email signature is ready',
    preview: 'It takes about a minute to add to your email.',
    content:
      deskText(`${senderOf(to, 'Your team')} set up a ${brandOf(to)} signature for you. It takes about a minute to add to your email.`) +
      card(to) +
      deskButton('Install my signature', to.url) +
      deskNote('Works with Gmail, Outlook and Apple Mail — on your computer and your phone. We’ll show you the steps for yours.'),
  });
}

export function installReminderEmail(to: StepsEmail): AppEmail {
  return toPerson(to, {
    subject: 'Your signature isn’t installed yet',
    eyebrow: 'Reminder',
    title: 'Your signature isn’t installed yet',
    preview: `Your ${brandOf(to)} signature is ready and waiting.`,
    content:
      deskText(`Your ${brandOf(to)} signature is ready, but it isn’t in your email yet. Click below and we’ll walk you through it.`) +
      card(to) +
      deskButton('Install now — 1 minute', to.url) +
      deskNote('Already added it? Open the link and press “I’ve added it” so we stop reminding you.'),
  });
}

export function signatureChangedEmail(to: StepsEmail): AppEmail {
  const who = to.departmentName ? `The ${escapeHtml(to.departmentName)} signature` : `The ${brandOf(to)} signature`;
  return toPerson(to, {
    subject: 'Your signature has a new look',
    eyebrow: 'Signature updated',
    title: 'Your signature has a new look',
    preview: 'Copy it into your email app again to use it.',
    content:
      deskText(`${who} has changed. Emails you send still use the old one until you copy the new one into your email app. It takes about a minute.`) +
      card(to) +
      deskButton('Get my new signature', to.url) +
      (to.senderFirstName ? deskNote(`Something look off? Reply to this email and ${escapeHtml(to.senderFirstName)} will see it.`) : ''),
  });
}

const toAdmins = (brand: EmailBrand, kind: string, email: Omit<Parameters<typeof appEmail>[1], 'ink' | 'reason'>) =>
  appEmail('sigkitt', {
    ...email,
    ink: VIOLET,
    reason: `${kind} go to the owner and admins of ${escapeHtml(brand.name)}. Change it in Email settings.`,
  });

export function campaignLiveEmail(
  brand: EmailBrand,
  campaign: {
    id: string;
    name: string;
    startsAt: Date;
    endsAt: Date | null;
    /** Null = everyone. */
    departments: string[] | null;
    people: number;
    bannerUrl: string;
    linkUrl: string | null;
  },
): AppEmail {
  const name = escapeHtml(campaign.name);
  const list = new Intl.ListFormat('en-AU');
  const title = `${campaign.name} is in ${campaign.people === 1 ? '1 signature' : `${whole(campaign.people)} signatures`}`;
  const day = (at: Date) => when(at, brand.timeZone, 'day');
  return toAdmins(brand, 'Campaign emails', {
    subject: title,
    eyebrow: 'Campaign live',
    title: escapeHtml(title),
    preview: `Your ${name} banner has switched on.`,
    content:
      deskText(
        `Your banner now shows under emails sent by ${campaign.departments ? escapeHtml(list.format(campaign.departments)) : 'everyone'} — nobody has to reinstall anything.`,
      ) +
      `<img src="${escapeHtml(campaign.bannerUrl)}" alt="${name}" width="528" style="display:block;width:100%;max-width:528px;height:auto;border-radius:8px;margin:0 0 20px;" />` +
      deskFacts([
        ['Runs', campaign.endsAt ? `${day(campaign.startsAt)} – ${day(campaign.endsAt)}` : `From ${day(campaign.startsAt)}`],
        ['Departments', campaign.departments ? escapeHtml(campaign.departments.join(', ')) : 'All departments'],
        ...(campaign.linkUrl ? [['Click link', escapeHtml(campaign.linkUrl.replace(/^https?:\/\//, ''))] as [string, string]] : []),
      ]) +
      deskButton('View campaign', appUrl('sigkitt', `/campaigns/${campaign.id}`)),
  });
}

export function monthlySummaryEmail(
  brand: EmailBrand,
  month: {
    /** "November" */
    name: string;
    clicks: number;
    bannerClicks: number;
    installed: number;
    people: number;
    /** First names of some who haven't installed. */
    notInstalled: string[];
    topLinks: { label: string; clicks: number }[];
  },
): AppEmail {
  const title = `${whole(month.clicks)} ${month.clicks === 1 ? 'click' : 'clicks'} from your signatures`;
  const waiting = month.people - month.installed;
  const named = month.notInstalled.slice(0, 3).map(escapeHtml);
  const names = waiting > named.length ? [...named, `${whole(waiting - named.length)} more`] : named;
  return toAdmins(brand, 'Monthly summaries', {
    subject: `${title} in ${month.name}`,
    eyebrow: `${month.name} summary`,
    title,
    preview: `How ${escapeHtml(brand.name)}’s signatures did in ${month.name}.`,
    content:
      numberTiles([
        [whole(month.clicks), 'Clicks'],
        [whole(month.bannerClicks), 'Banner clicks'],
        [`${whole(month.installed)}/${whole(month.people)}`, 'Installed'],
      ]) +
      (waiting > 0
        ? callout(
            `<b>${waiting === 1 ? '1 person hasn’t' : `${whole(waiting)} people haven’t`} installed yet</b> — ${new Intl.ListFormat('en-AU').format(names)}. Send them their steps again from Team.`,
            '#8a5200',
            '#fff7ec',
          )
        : '') +
      (month.topLinks.length ? deskFacts(month.topLinks.map((l, i) => [`${i + 1}. ${whole(l.clicks)}`, escapeHtml(l.label)])) : '') +
      deskButton('Open analytics', appUrl('sigkitt', '/analytics')),
  });
}
