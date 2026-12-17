/** The frame Addey's and SigKitt's emails share: the app's name on top, one card, quiet footer. */
import { dashboardUrl } from './branding.js';
import { deskEyebrow, deskFooter, deskTitle, emailPage } from './desk-template.js';

export interface AppEmail {
  subject: string;
  html: string;
}

export interface EmailBrand {
  name: string;
  timeZone: string;
}

const APPS = {
  addey: { name: 'Addey', initial: 'A', colour: '#2bbcf4', width: 680, emailSettings: '/settings/notifications' },
  sigkitt: { name: 'SigKitt', initial: 'S', colour: '#8952cd', width: 600, emailSettings: '/settings' },
};

/** A page of one of the apps, opened inside ProDesk. */
export const appUrl = (app: keyof typeof APPS, path: string) => dashboardUrl(`/${app}${path === '/' ? '' : path}`);

export const whole = (n: number) => n.toLocaleString('en-AU');

export const when = (at: Date, timeZone: string, style: 'day' | 'time' | 'both') =>
  new Intl.DateTimeFormat('en-AU', {
    timeZone,
    ...(style === 'time' ? {} : { day: 'numeric', month: 'long', year: 'numeric' }),
    ...(style === 'day' ? {} : { hour: 'numeric', minute: '2-digit' }),
  }).format(at);

/** A tinted box for the one fact that matters. `html` must already be safe. */
export const callout = (html: string, ink: string, paper: string) =>
  `<table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin:0 0 20px;"><tr><td style="background:${paper};border-radius:10px;padding:16px 18px;font-size:14px;line-height:22px;color:${ink};">${html}</td></tr></table>`;

/** Numbers side by side. Both halves must already be safe. */
export function numberTiles(tiles: [value: string, label: string][]): string {
  const gap = '<td width="10" style="font-size:0;">&nbsp;</td>';
  const width = Math.floor(100 / tiles.length);
  return `<table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin:0 0 24px;"><tr>${tiles
    .map(
      ([value, label]) =>
        `<td width="${width}%" style="padding:14px 16px;background:#f5f6f6;border-radius:10px;"><span style="display:block;font-size:22px;line-height:28px;font-weight:600;color:#0a0a0a;">${value}</span><span style="font-size:12px;line-height:18px;color:#6c7272;">${label}</span></td>`,
    )
    .join(gap)}</tr></table>`;
}

export function appEmail(
  app: keyof typeof APPS,
  input: {
    subject: string;
    eyebrow: string;
    ink: string;
    /** Already safe HTML, like `content`, `preview` and `reason`. */
    title: string;
    content: string;
    preview: string;
    /** Why they got this. */
    reason: string;
  },
): AppEmail {
  const { name, initial, colour, width, emailSettings } = APPS[app];
  return {
    subject: input.subject,
    html: emailPage({
      title: input.title,
      preview: input.preview,
      width,
      // Text, not the logo: email clients strip SVG and there is no hosted PNG yet.
      header: `<table cellpadding="0" cellspacing="0" role="presentation"><tr><td width="36" height="36" align="center" style="background:${colour};border-radius:8px;color:#ffffff;font-size:18px;font-weight:700;">${initial}</td><td style="padding-left:10px;"><span style="display:block;font-size:17px;line-height:20px;font-weight:700;color:#0a0a0a;">${name}</span><span style="display:block;font-size:10px;line-height:14px;letter-spacing:0.6px;color:#8a8f8f;">BY PRODESK</span></td></tr></table>`,
      card: deskEyebrow(input.eyebrow, input.ink) + deskTitle(input.title) + input.content,
      footer: deskFooter(
        input.reason,
        [
          [`${name} by ProDesk`, appUrl(app, '/')],
          ['Help centre', appUrl(app, '/support')],
          ['Email settings', appUrl(app, emailSettings)],
        ],
        `© ${new Date().getFullYear()} ProDesk`,
      ),
    }),
  };
}
