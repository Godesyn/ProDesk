/** Turning a signature into what someone pastes into their email app. */
import type { EmailApp } from '@server/modules/signatures/install-status';
import { redirectorHost } from '@shared/lib/origins';
import {
  SOCIAL_ICON_KEYS,
  generateSignatureHtmlForExport,
  iconInk,
  makeSignatureUrlsAbsolute,
  type IconUrlMap,
  type SignatureData,
  type SocialIconKey,
} from '@shared/signatures';

/** Whose signature it is: what its links and its banner are counted under. */
export interface Owner {
  brandId: string;
  memberId: string;
  departmentId: string;
}

type AskForIcons = (requests: { key: SocialIconKey; color: string }[]) => Promise<IconUrlMap>;

/** On the person's own computer the link server has no https. */
const redirector = () => {
  const host = redirectorHost();
  return host && `${/^(localhost|127\.)/.test(host) ? 'http' : 'https'}://${host}`;
};

/**
 * `data` without any campaign in it: the banner is one fixed address per person, and
 * the link server decides what it shows. That is how a campaign starts and stops
 * without anybody copying their signature again.
 */
export async function emailHtml(data: SignatureData, owner: Owner, askForIcons: AskForIcons): Promise<string> {
  const base = redirector();
  const keys = SOCIAL_ICON_KEYS.filter((key) => data[key].trim());
  // Pictures, because Gmail and Outlook drop drawn icons. Without them a signature still works.
  const icons = keys.length ? await askForIcons(keys.map((key) => ({ key, color: iconInk(data) }))).catch(() => ({})) : {};
  const banner = `${base}/b/${owner.memberId}`;
  const ready: SignatureData =
    base && (data.campaignBanner || data.showBanner) ? { ...data, showBanner: true, bannerUrl: banner, bannerLinkUrl: `${banner}/go` } : data;
  return makeSignatureUrlsAbsolute(
    generateSignatureHtmlForExport(
      ready,
      icons,
      base ? { redirectorBase: base, brandId: owner.brandId, signatureBrandId: owner.departmentId, memberId: owner.memberId } : undefined,
    ),
  );
}

/** Looks like the signature when pasted. Throws when the browser won't let us. */
async function copyRich(html: string): Promise<void> {
  if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    try {
      const text = new DOMParser().parseFromString(html.replace(/<\/(tr|p|div)>/g, '</$1>\n'), 'text/html').body.textContent ?? '';
      return await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([text.replace(/\s*\n\s*/g, '\n').trim()], { type: 'text/plain' }),
        }),
      ]);
    } catch {
      // The older way still works in some browsers.
    }
  }
  const holder = Object.assign(document.createElement('div'), { contentEditable: 'true', innerHTML: html });
  holder.style.cssText = 'position:fixed;left:-9999px;top:0;background:#fff';
  document.body.append(holder);
  const selection = getSelection()!;
  selection.selectAllChildren(holder);
  const copied = document.execCommand('copy');
  selection.removeAllRanges();
  holder.remove();
  if (!copied) throw new Error('The browser refused to copy');
}

/** Everything takes the finished look, except apps that ask for the code. */
export const copyFor = (app: EmailApp, html: string): Promise<void> =>
  app === 'other' ? navigator.clipboard.writeText(html) : copyRich(html);
