/**
 * The ProDesk account-email shell: a white card on a pale ground, with a small
 * label, a title and plain text. Used by the new sign-up flow's emails; older
 * emails still use `common-template.ts`.
 *
 * Everything is tables and inline styles with a system font stack, because that
 * is what Outlook and Gmail actually render. The logo is text for now — email
 * clients strip SVG, and there is no hosted PNG of the new logo yet.
 */
import { appBaseUrl } from './branding.js';

const FONT = "Inter,'Helvetica Neue',Helvetica,Arial,sans-serif";
const PRIVACY_URL = 'https://www.prodesk.com/legal/privacy.html';

/** Escape user-supplied text (names, brand names, emails) for the HTML body. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** A paragraph. `html` must already be safe. */
export function deskText(html: string): string {
  return `<p style="margin:0 0 20px;font-size:15px;line-height:24px;color:#4b4f4f;">${html}</p>`;
}

/** The quiet last line of a card. */
export function deskNote(html: string): string {
  return `<p style="margin:0;font-size:13px;line-height:20px;color:#8a8f8f;">${html}</p>`;
}

export function deskButton(label: string, url: string): string {
  return `<table cellpadding="0" cellspacing="0" role="presentation" style="margin:4px 0 24px;"><tr><td style="background:#0a0a0a;border-radius:8px;"><a href="${url}" style="display:inline-block;padding:14px 24px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;font-family:${FONT};">${label}</a></td></tr></table>`;
}

/** Label and value pairs, one per line. Values must already be safe HTML. */
export function deskFacts(rows: [label: string, value: string][]): string {
  const cell = 'padding:11px 0;border-top:1px solid #eceeee;font-size:14px;line-height:20px;';
  return `<table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin:0 0 24px;">${rows
    .map(
      ([label, value]) =>
        `<tr><td valign="top" style="${cell}width:120px;color:#8a8f8f;">${label}</td><td valign="top" style="${cell}color:#0a0a0a;font-weight:500;">${value}</td></tr>`,
    )
    .join('')}</table>`;
}

/** The line above a card's title. */
export function deskEyebrow(text: string, colour = '#4b4f4f'): string {
  return `<p style="margin:0 0 18px;font-size:12px;font-weight:600;letter-spacing:0.3px;text-transform:uppercase;color:${colour};">${text}</p>`;
}

/** The whole page around a white card. Every part is already safe HTML. */
export function emailPage(input: {
  title: string;
  /** Hidden line most inboxes show next to the subject. */
  preview: string;
  width: number;
  header: string;
  card: string;
  footer: string;
}): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${input.title}</title>
</head>
<body style="margin:0;padding:0;background:#f5f6f6;font-family:${FONT};">
  <div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${input.preview}</div>
  <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background:#f5f6f6;">
    <tr>
      <td align="center" style="padding:40px 12px;">
        <table width="${input.width}" cellpadding="0" cellspacing="0" role="presentation" style="width:100%;max-width:${input.width}px;">
          <tr>
            <td style="padding:0 4px 24px;">${input.header}</td>
          </tr>
          <tr>
            <td style="background:#ffffff;border-radius:16px;padding:40px 36px;">
              ${input.card}
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:28px 12px 0;font-size:12px;line-height:22px;color:#8a8f8f;">
              ${input.footer}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export const deskTitle = (text: string) =>
  `<h1 style="margin:0 0 20px;font-size:28px;line-height:34px;font-weight:600;letter-spacing:-0.4px;color:#0a0a0a;">${text}</h1>`;

/** Footer links, dot-separated, then the year. */
export const deskFooter = (reason: string, links: [label: string, url: string][], signature: string) =>
  `${reason}<br />
              ${links.map(([label, url]) => `<a href="${url}" style="color:#4b4f4f;text-decoration:none;">${label}</a>`).join('\n              &nbsp;·&nbsp;\n              ')}<br />
              ${signature}`;

export function deskEmail(input: {
  eyebrow: string;
  title: string;
  /** Card content, already safe HTML. */
  content: string;
  /** Hidden line most inboxes show next to the subject. */
  preview: string;
  /** Why they got this, already safe HTML. The default is for account holders. */
  reason?: string;
}): string {
  return emailPage({
    title: input.title,
    preview: input.preview,
    width: 600,
    header: '<span style="font-size:22px;font-weight:800;font-style:italic;letter-spacing:-0.3px;color:#0a0a0a;">ProDesk</span>',
    card: deskEyebrow(input.eyebrow) + deskTitle(input.title) + input.content,
    footer: deskFooter(
      input.reason ?? 'You’re receiving this because you have a ProDesk account.',
      [
        ['Help centre', `${appBaseUrl()}/support`],
        ['Privacy', PRIVACY_URL],
      ],
      `© ${new Date().getFullYear()} ProDesk`,
    ),
  });
}
