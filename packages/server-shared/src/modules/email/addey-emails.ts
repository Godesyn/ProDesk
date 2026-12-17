/** Emails about a brand's codes and campaigns. Pure: sending is short-links/alerts.ts. */
import { env } from '../../lib/env.js';
import { linkLabel, linkPath, shortDestination, type Link } from '../short-links/activation.js';
import { appEmail, appUrl, callout, numberTiles, when, whole, type AppEmail, type EmailBrand } from './app-email.js';
import { deskButton, deskFacts, deskNote, deskText, escapeHtml } from './desk-template.js';

type Code = Pick<Link, 'id' | 'kind' | 'slug' | 'nickname'>;

const BLUE = '#0e7ca8';
const RED = '#b42318';
const AMBER = '#8a5200';

const shortAddress = (slug: string) => `${env.VITE_REDIRECTOR_PRODESK_ORIGIN.replace(/^www\./, '')}/${slug}`;
const addey = (path: string) => appUrl('addey', path);
const nameOf = (code: Code) => escapeHtml(linkLabel(code));

type Page = Omit<Parameters<typeof appEmail>[1], 'reason'> & { brand: EmailBrand; reason?: string };
const page = ({ brand, reason, ...email }: Page) =>
  appEmail('addey', { ...email, reason: reason ?? `You’re receiving this because ${escapeHtml(brand.name)} uses Addey.` });

export function codeLiveEmail(brand: EmailBrand, code: Code & { destinationUrl: string | null }, price: string | null): AppEmail {
  return page({
    brand,
    subject: `${linkLabel(code)} is live`,
    eyebrow: 'Code is live',
    ink: BLUE,
    title: `${nameOf(code)} is live`,
    preview: 'Your QR code and short link are switched on.',
    content:
      deskText('Your QR code and short link are switched on. Print it anywhere — you can change where it goes any time.') +
      deskFacts([
        ['Short link', escapeHtml(shortAddress(code.slug))],
        ...(code.destinationUrl ? [['Goes to', escapeHtml(shortDestination(code.destinationUrl))] as [string, string]] : []),
        ...(price ? [['Price', `${price} a month while it’s live`] as [string, string]] : []),
      ]) +
      deskButton('View code', addey(linkPath(code))) +
      deskNote('The printed code never changes — only where it sends people.'),
  });
}

export function destinationDownEmail(
  brand: EmailBrand,
  code: Code,
  down: { url: string; reason: string; since: Date; clicksLastHour: number },
): AppEmail {
  const { clicksLastHour: n } = down;
  return page({
    brand,
    subject: `${linkLabel(code)} points to a broken page`,
    eyebrow: 'Page not loading',
    ink: RED,
    title: `${nameOf(code)} points to a broken page`,
    preview: `${escapeHtml(shortDestination(down.url))} isn’t loading.`,
    content:
      callout(
        `<b>${escapeHtml(shortDestination(down.url))}</b> hasn’t loaded since ${when(down.since, brand.timeZone, 'time')} (${escapeHtml(down.reason)}).${
          n > 0 ? ` ${whole(n)} ${n === 1 ? 'person' : 'people'} opened it in the last hour.` : ''
        }`,
        RED,
        '#fdecec',
      ) +
      deskText('Point the code somewhere that works — anything already printed keeps working as soon as you save.') +
      deskButton(code.kind === 'campaign' ? 'Edit schedule' : 'Change destination', addey(linkPath(code))) +
      deskNote('We check the pages behind your live codes every 5 minutes, and this clears by itself when the page is back.'),
  });
}

export function campaignSwitchedEmail(
  brand: EmailBrand,
  code: Code,
  now: { name: string; url: string | null; until: Date | null; then: string | null },
): AppEmail {
  return page({
    brand,
    subject: `${now.name} is now live`,
    eyebrow: 'Campaign update',
    ink: BLUE,
    title: `${escapeHtml(now.name)} is now live`,
    preview: `${nameOf(code)} switched page on schedule.`,
    content:
      deskText(`Your campaign code “${nameOf(code)}” switched page on schedule. Same printed code, new page — no reprint needed.`) +
      deskFacts([
        ['Now sends to', escapeHtml(now.url ? shortDestination(now.url) : 'your message')],
        ...(now.until ? [['Until', when(now.until, brand.timeZone, 'both')] as [string, string]] : []),
        ...(now.then ? [['Then', escapeHtml(now.then)] as [string, string]] : []),
      ]) +
      deskButton('View campaign', addey(linkPath(code))),
  });
}

export function milestoneEmail(brand: EmailBrand, code: Code, clicks: number): AppEmail {
  const title = `${nameOf(code)} passed ${whole(clicks)} clicks`;
  return page({
    brand,
    subject: `${linkLabel(code)} passed ${whole(clicks)} clicks`,
    eyebrow: 'Milestone',
    ink: BLUE,
    title,
    preview: title,
    content:
      deskText(`More than ${whole(clicks)} clicks and scans so far. See when people use it and where they are.`) +
      deskButton('See the numbers', addey(linkPath(code))),
  });
}

/** Sent PARKING_WARNING_DAYS before a switched-off code is deleted. */
export function parkedEmail(brand: EmailBrand, code: Code, deletedOn: Date): AppEmail {
  const day = when(deletedOn, brand.timeZone, 'day');
  return page({
    brand,
    subject: `${linkLabel(code)} will be deleted on ${day}`,
    eyebrow: 'Heads up',
    ink: AMBER,
    title: `${nameOf(code)} will be deleted soon`,
    preview: `It has been switched off for a while and goes on ${day}.`,
    content:
      deskText(
        'This code is switched off. Codes that stay off for 30 days are deleted, and anyone who scans it will see that it isn’t active any more.',
      ) +
      callout(`<b>Deletes on ${day}.</b> Printed copies will stop working for good.`, AMBER, '#fff7ec') +
      deskButton('Switch it back on', addey(linkPath(code))) +
      deskNote('Don’t need it any more? Do nothing — we’ll tidy it up for you.'),
  });
}

export function weeklySummaryEmail(
  brand: EmailBrand,
  week: { clicks: number; previous: number; liveCodes: number; top: (Code & { clicks: number })[] },
): AppEmail {
  const change = week.previous > 0 ? Math.round(((week.clicks - week.previous) / week.previous) * 100) : null;
  const clicks = `${whole(week.clicks)} ${week.clicks === 1 ? 'click' : 'clicks'}`;
  return page({
    brand,
    subject: `${clicks} last week`,
    eyebrow: 'Your week',
    ink: BLUE,
    title: `${clicks} last week`,
    preview: `How ${escapeHtml(brand.name)}’s codes did last week.`,
    reason: `You’re getting this weekly summary because ${escapeHtml(brand.name)} uses Addey. Change it in Email settings.`,
    content:
      numberTiles([
        [whole(week.clicks), 'Clicks and scans'],
        [change === null ? '–' : `${change > 0 ? '+' : ''}${change}%`, 'Than the week before'],
        [whole(week.liveCodes), week.liveCodes === 1 ? 'Live code' : 'Live codes'],
      ]) +
      (week.top.length ? deskFacts(week.top.map((c, i) => [`${i + 1}. ${whole(c.clicks)}`, nameOf(c)])) : '') +
      deskButton('Open analytics', addey('/analytics')),
  });
}
