/**
 * What people see when a code can't send them anywhere. They are strangers with a
 * phone in their hand: each page is one small self-contained file, and shows the
 * business's name, never what the business calls the code among themselves.
 */
import { db, eq, sql } from '@prodesk/server-shared/db';
import { brands, linkSettings, retiredSlugs } from '@prodesk/server-shared/db/schema';
import { isHttpUrl } from '@prodesk/server-shared/lib/http-url';
import { appOrigin } from './origin.js';

/** Escape the five characters that matter for HTML text/attribute contexts. */
export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface PublicBrand {
  name: string;
  logoUrl: string | null;
  website: string | null;
  phone: string | null;
}

const asWebsite = (value: string | null): string | null => {
  const url = value?.trim() && (/^https?:\/\//i.test(value.trim()) ? value.trim() : `https://${value.trim()}`);
  return url && isHttpUrl(url) ? url : null;
};

/** What the brand wants shown, or null when it has turned branding off. */
export async function publicBrand(brandId: string): Promise<PublicBrand | null> {
  const [row] = await db
    .select({
      name: brands.businessName,
      logoUrl: brands.logoUrl,
      website: sql<string | null>`coalesce(${linkSettings.pausedWebsite}, ${brands.website})`,
      phone: sql<string | null>`coalesce(${linkSettings.pausedPhone}, ${brands.phone})`,
      branded: sql<boolean>`coalesce(${linkSettings.brandedPausedPage}, true)`,
    })
    .from(brands)
    .leftJoin(linkSettings, eq(linkSettings.brandId, brands.id))
    .where(eq(brands.id, brandId))
    .limit(1);
  if (!row?.branded) return null;
  return { ...row, website: asWebsite(row.website), phone: row.phone?.trim() || null };
}

/** Whose code this used to be, if it was ever in print. */
export async function formerOwner(slug: string): Promise<{ brandId: string | null } | null> {
  const [row] = await db
    .select({ brandId: retiredSlugs.brandId })
    .from(retiredSlugs)
    .where(eq(retiredSlugs.slug, slug.toLowerCase()))
    .limit(1);
  return row ?? null;
}

const CLOCK = '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>';
const QUESTION = '<circle cx="12" cy="12" r="9"/><path d="M9.2 9.2a2.8 2.8 0 0 1 5.4 1c0 1.8-2.6 2.2-2.6 3.8M12 17h.01"/>';

function page(input: {
  brand: PublicBrand | null;
  icon: string;
  title: string;
  text?: string;
  /** Goes first, above the website and phone buttons. */
  action?: { label: string; href: string };
  /** Goes under the text as it is, so it has to be safe already. */
  more?: string;
}): string {
  const { brand } = input;
  const site = brand?.website;
  const actions = [
    ...(input.action ? [input.action] : []),
    ...(site ? [{ label: `Visit ${new URL(site).hostname.replace(/^www\./, '')}`, href: site }] : []),
    ...(brand?.phone ? [{ label: `Call ${brand.phone}`, href: `tel:${brand.phone.replace(/[^+\d]/g, '')}` }] : []),
  ];
  const initial = brand?.name.trim()[0]?.toUpperCase() ?? '';
  const header = !brand
    ? ''
    : `<div class="brand">${
        brand.logoUrl && isHttpUrl(brand.logoUrl)
          ? `<img src="${escapeHtml(brand.logoUrl)}" alt="" width="56" height="56">`
          : `<span class="tile" aria-hidden="true">${escapeHtml(initial)}</span>`
      }<b>${escapeHtml(brand.name)}</b></div>`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escapeHtml([input.title.slice(0, 60), brand?.name].filter(Boolean).join(' · '))}</title>
<style>
*{box-sizing:border-box}
body{margin:0;min-height:100vh;min-height:100dvh;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;background:#f5f6f6;color:#121414;font:16px/24px -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased}
main{width:100%;max-width:400px;padding:32px 24px 24px;border-radius:16px;background:#fff;text-align:center;overflow-wrap:anywhere}
.brand{display:flex;flex-direction:column;align-items:center;gap:10px;margin-bottom:28px;font-size:15px}
.brand img,.tile{width:56px;height:56px;border-radius:12px}
.brand img{object-fit:contain}
.tile{display:grid;place-items:center;background:#121414;color:#fff;font-size:24px;font-weight:600}
svg{display:block;margin:0 auto 14px;color:#6c7272}
h1{margin:0 0 24px;font-size:21px;line-height:28px;font-weight:600;letter-spacing:-.01em;text-wrap:balance;white-space:pre-line}
h1:has(+p){margin-bottom:8px}
p{margin:0 0 24px;color:#4b4f4f;font-size:15px}
a.go{display:block;margin-top:8px;padding:13px 16px;border:1px solid #dcdfe0;border-radius:10px;color:#121414;font-weight:500;font-size:15px;text-decoration:none}
a.go:first-of-type{border-color:#121414;background:#121414;color:#fff}
footer{margin-top:20px;font-size:12px;color:#6c7272}
footer a{color:inherit;text-decoration:none}
footer a:hover{text-decoration:underline}
b{font-weight:600}
p b{color:#121414}
p span{display:block}
</style>
</head>
<body>
<main>
${header}<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${input.icon}</svg>
<h1>${escapeHtml(input.title)}</h1>
${input.text ? `<p>${escapeHtml(input.text)}</p>` : ''}${input.more ?? ''}
${actions.map((a) => `<a class="go" href="${escapeHtml(a.href)}">${escapeHtml(a.label)}</a>`).join('\n')}
</main>
<footer><a href="${escapeHtml(appOrigin())}">QR by Addey · part of ProDesk</a></footer>
</body>
</html>`;
}

const hasSomewhere = (brand: PublicBrand | null) => !!(brand?.website || brand?.phone);

/** Switched off, after having been live. */
export const pausedHtml = (brand: PublicBrand | null) =>
  page({
    brand,
    icon: CLOCK,
    title: 'This link is taking a short break',
    text: `${brand ? brand.name : 'The owner'} will switch it back on soon.${hasSomewhere(brand) ? ' In the meantime:' : ''}`,
  });

/**
 * Live, but the page behind it isn't loading for us. We could be wrong (a site can
 * turn robots away and welcome people), so the page itself is always one tap away.
 */
export const destinationDownHtml = (brand: PublicBrand | null, target: string) =>
  page({
    brand,
    icon: CLOCK,
    title: 'This page isn’t loading right now',
    text: 'It should be back soon.',
    action: { label: 'Try it anyway', href: target },
  });

/** Never switched on: whoever is scanning it is almost certainly its owner. */
export const notLiveYetHtml = () =>
  page({
    brand: null,
    icon: CLOCK,
    title: 'This code isn’t live yet',
    text: 'If it’s yours, switch it on in Addey and scan it again.',
  });

/** Deleted, or never existed. */
export const notActiveHtml = (brand: PublicBrand | null) =>
  page({
    brand,
    icon: QUESTION,
    title: 'This code isn’t active any more',
    text: hasSomewhere(brand)
      ? 'It may have been replaced. Ask for a new one, or:'
      : 'It may have been replaced. Ask the business for a new one, or visit their website.',
  });

/**
 * When it's back, in the visitor's own time zone (the server can't know it; without
 * JavaScript they see UTC), with how long that is. A page left open moves on by itself.
 */
const WHEN_BACK = `<script>
(function () {
  var el = document.getElementById('at'), out = document.getElementById('in');
  var at = new Date(el.getAttribute('datetime')), done = false;
  if (isNaN(at.getTime())) return;
  try {
    el.textContent = at.toLocaleString(undefined, { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
  } catch (e) {}
  function say(n, unit) { return 'In ' + n + ' ' + unit + (n === 1 ? '' : 's'); }
  (function tick() {
    var ms = at.getTime() - Date.now();
    if (ms <= 0) {
      out.textContent = 'Opening…';
      if (!done) { done = true; location.reload(); }
      return;
    }
    var mins = Math.floor(ms / 60000), hours = Math.floor(mins / 60), days = Math.floor(hours / 24);
    out.textContent = days ? say(days, 'day') : hours ? say(hours, 'hour') : mins ? say(mins, 'minute') : 'In under a minute';
    setTimeout(tick, hours ? 60000 : 1000);
  })();
})();
</script>`;

/** A campaign with nothing scheduled right now, and the words its owner chose for that. */
export const messageHtml = (brand: PublicBrand | null, message: string, backAt: Date | null) =>
  page({
    brand,
    icon: CLOCK,
    title: message,
    more: backAt
      ? `<p>Back on <b><time id="at" datetime="${backAt.toISOString()}">${backAt.toUTCString().replace(/:\d\d GMT$/, ' UTC')}</time></b><span id="in"></span></p>${WHEN_BACK}`
      : undefined,
  });
