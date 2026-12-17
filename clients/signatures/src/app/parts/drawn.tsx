import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BLANK, type SignatureContent } from '@server/modules/signatures/content';
import { generateSignatureHtml, type SignatureData } from '@shared/signatures';
import { cn } from '@shared/lib/utils';

/** The banner a campaign is showing right now. */
export interface LiveBanner {
  imageUrl: string;
  linkUrl: string | null;
}

/** A signature as it looks today: complete, and with the campaign's banner if it wants one. */
export function drawnData(content: SignatureContent, campaign?: LiveBanner | null): SignatureData {
  const data: SignatureData = { ...BLANK, ...content };
  if (!data.campaignBanner || !campaign) return data;
  return { ...data, showBanner: true, bannerUrl: campaign.imageUrl, bannerLinkUrl: campaign.linkUrl ?? '' };
}

/** Where someone reads the email. */
export type ReaderApp = 'gmail' | 'outlook' | 'apple';

/** Fonts that come with every computer. The others only show where someone has installed them. */
export const isEverywhere = (fontFamily: string) => !/^["']?(Inter|Archivo|Fraunces|Space Grotesk|Work Sans|DM Sans|Source Serif 4|IBM Plex Sans)/.test(fontFamily);

/** What an email app leaves of it: no app loads a font, and Outlook for Windows draws no round corners. */
function readIn(html: string, app?: ReaderApp): string {
  if (!app) return html;
  const fonts = html.replace(/font-family:\s*(?:'|&#39;|&quot;)([\w ]+)(?:'|&#39;|&quot;),\s*/g, (whole, name: string) => (isEverywhere(name) ? whole : 'font-family:'));
  return app === 'outlook' ? fonts.replace(/border-radius:[^;"]*;?/g, '') : fonts;
}

/**
 * The signature itself. Drawn in a shadow root: it is email HTML, so neither the
 * page's styles may reach it nor the other way round. A picture, not something to
 * click: its links would take people out of the app.
 */
export function Drawn({ data, as, className }: { data: SignatureData; as?: ReaderApp; className?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const html = useMemo(() => readIn(generateSignatureHtml(data), as), [data, as]);
  useLayoutEffect(() => {
    const root = host.current!.shadowRoot ?? host.current!.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>:host{all:initial;display:block;pointer-events:none}img{max-width:100%}</style>${html}`;
    for (const link of root.querySelectorAll('a')) link.tabIndex = -1;
  }, [html]);
  return <div ref={host} role="img" aria-label={`Signature of ${data.fullName || 'a teammate'}`} className={className} />;
}

/** The same, made small enough to fit its box. `width` is how wide the email is. */
export function Thumb({ data, width = 420, className }: { data: SignatureData; width?: number; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<{ scale: number; left: number; top: number }>();
  useLayoutEffect(() => {
    const measure = () => {
      const { clientWidth: w, clientHeight: h } = box.current!;
      const needs = inner.current!;
      const scale = Math.min(1, w / needs.offsetWidth, h / Math.max(1, needs.offsetHeight));
      setFit({ scale, left: (w - needs.offsetWidth * scale) / 2, top: (h - needs.offsetHeight * scale) / 2 });
    };
    const watch = new ResizeObserver(measure);
    watch.observe(box.current!);
    watch.observe(inner.current!);
    return () => watch.disconnect();
  }, []);
  return (
    <div ref={box} className={cn('relative overflow-hidden', className)}>
      <div
        ref={inner}
        className="absolute box-content origin-top-left p-5"
        style={{ width, transform: fit && `translate(${fit.left}px,${fit.top}px) scale(${fit.scale})`, visibility: fit ? undefined : 'hidden' }}
      >
        <Drawn data={data} />
      </div>
    </div>
  );
}
