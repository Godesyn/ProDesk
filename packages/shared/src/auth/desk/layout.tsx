import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check } from '../../components/icons';
import { useTRPC } from '../../lib/trpc';
import { cn, formatPrice } from '../../lib/utils';
import { ProdeskLogo, ProdeskMark } from '../../components/prodesk/prodesk-logo';
import type { StarterApp } from './starter-app';

const FONT = "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif";

export const TERMS_URL = 'https://www.prodesk.com/legal/terms.html';
export const PRIVACY_URL = 'https://www.prodesk.com/legal/privacy.html';

/** Public prices from the catalogue; undefined while loading or if unavailable. */
export function useAppPrices() {
  const trpc = useTRPC();
  return useQuery({ ...trpc.marketing.prices.queryOptions(), retry: false }).data;
}

/**
 * Frame for every signed-out and set-up screen: a dark picture panel on the
 * left, one 360px column on the right. Phones get the column alone, with the
 * main button (see `Actions`) at the bottom of the screen.
 */
export function DeskAuthLayout({
  app,
  headline,
  intro,
  art,
  corner,
  soft,
  children,
}: {
  app: StarterApp | null;
  /** One string per line. */
  headline: string[];
  intro: ReactNode;
  art?: ReactNode;
  /** Small control in the top-right corner (e.g. "Log out"). */
  corner?: ReactNode;
  /** Grey ground on phones (the log-in screens). */
  soft?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'flex min-h-dvh text-[#0a0a0a] antialiased lg:bg-white',
        soft ? 'bg-[#f4f5f5]' : 'bg-white',
      )}
      style={{ fontFamily: FONT }}
    >
      <aside className="sticky top-0 hidden h-screen w-[45.3%] max-w-[820px] shrink-0 flex-col overflow-hidden bg-[#0a0d0e] px-[46px] pb-12 pt-[46px] text-white lg:flex">
        <PanelLight />
        <ProdeskLogo className="relative h-[29px] w-auto self-start" />
        <div className="relative mt-[clamp(20px,7vh,64px)]">
          <span className="inline-flex h-[22px] items-center rounded-full bg-[#242a2c] px-3 text-[11px] font-medium">
            Your brand in one place
          </span>
          <h2 className="mt-3 text-[34px] font-semibold leading-[38px] tracking-[-0.02em] xl:text-[41px] xl:leading-[45px]">
            {headline.map((line) => (
              <span key={line} className="block">
                {line}
              </span>
            ))}
          </h2>
          <p className="mt-[clamp(12px,3.4vh,32px)] max-w-[410px] text-[14px] leading-[19px] text-[#b3b8b9]">
            {intro}
          </p>
          {art && (
            <div
              className="mt-[clamp(16px,3.4vh,30px)] [zoom:0.76] [@media(min-width:1280px)_and_(min-height:821px)]:[zoom:1]"
              aria-hidden
            >
              {art}
            </div>
          )}
        </div>
        <PanelFacts app={app} />
      </aside>

      <main className="relative flex min-w-0 flex-1 flex-col px-5 pb-7 pt-6 lg:px-8 lg:py-12">
        <div className="flex min-h-9 items-center justify-between lg:absolute lg:inset-x-8 lg:top-6">
          <ProdeskLogo className="h-6 w-auto lg:hidden" />
          <div className="ml-auto text-[13px] text-[#6c7272]">{corner}</div>
        </div>
        <div className="mx-auto flex w-full max-w-[440px] flex-1 flex-col pt-7 lg:my-auto lg:max-w-[360px] lg:flex-none lg:pt-0">
          {children}
        </div>
      </main>
    </div>
  );
}

/** Soft light on the dark panel, standing in for the studio photo. */
function PanelLight() {
  return (
    <div
      className="pointer-events-none absolute inset-0"
      aria-hidden
      style={{
        background: [
          'radial-gradient(90% 55% at 70% 78%, rgba(96,40,32,.26), transparent 75%)',
          'radial-gradient(80% 60% at 100% 10%, rgba(52,68,74,.30), transparent 75%)',
        ].join(','),
      }}
    />
  );
}

function PanelFacts({ app }: { app: StarterApp | null }) {
  const prices = useAppPrices();
  const price = app === 'sigkitt' ? prices?.sigkittPerson : prices?.addeyLiveCode;
  const unit = app === 'sigkitt' ? 'person' : 'live code';
  const facts = [
    'Free to build',
    ...(price ? [`${formatPrice(price.amount, price.currency)} per ${unit} / month`] : []),
    'Cancel any time',
  ];
  return (
    <ul className="relative mt-auto flex flex-wrap gap-x-4 gap-y-1 pt-6 text-[12px] text-[#b3b8b9]">
      {facts.map((f) => (
        <li key={f} className="flex items-center gap-1.5">
          <Check className="h-3 w-3" strokeWidth={2} />
          {f}
        </li>
      ))}
    </ul>
  );
}

/** A form that fills the column, so `Actions` can sit at the bottom on phones. */
export const FORM = 'flex flex-1 flex-col lg:block';

export function Actions({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('mt-auto flex flex-col gap-3 pt-6 lg:pt-5', className)}>{children}</div>;
}

/** "STEP n OF 3" with its bars; or, joining a team (no brand to set up), "YOU'RE INVITED" with two. */
export function Steps({ at, invited }: { at: 1 | 2 | 3; invited?: boolean }) {
  return (
    <div className="mb-7">
      <p className="text-[11px] uppercase tracking-[0.14em] text-[#5c6263]">
        {invited ? 'You’re invited' : `Step ${at} of 3`}
      </p>
      <div className="mt-2.5 flex gap-2" aria-hidden>
        {(invited ? [1, 2] : [1, 2, 3]).map((n) => (
          <span
            key={n}
            className={cn('h-[3px] w-[63px] rounded-full', n <= at ? 'bg-[#55595a]' : 'bg-[#e3e6e6]')}
          />
        ))}
      </div>
    </div>
  );
}

export function Title({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="mb-5">
      <h1 className="text-[26px] font-semibold leading-8 tracking-[-0.01em]">{children}</h1>
      {sub && <p className="mt-2 text-[14px] leading-5 text-[#5c6263]">{sub}</p>}
    </div>
  );
}

/** Full-screen wait, used while the session and the user load. */
export function DeskLoading({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="grid min-h-screen place-items-center bg-white text-[#0a0a0a]" role="status">
      <ProdeskMark className="h-9 w-auto animate-pulse" />
      <span className="sr-only">{label}…</span>
    </div>
  );
}
