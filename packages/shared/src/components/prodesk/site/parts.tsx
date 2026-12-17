import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Link } from 'wouter';
import { useQuery } from '@tanstack/react-query';
import { Menu, Play, Plus, X } from '../../icons';
import { PRODESK_ORIGINS, originUrl } from '../../../lib/origins';
import { useTRPC } from '../../../lib/trpc';
import { cn } from '../../../lib/utils';
import { AppTile, PRODESK_APPS, type ProdeskAppId } from '../app-tile';

/*
 * What the public pages of ProDesk and its apps are made of. Each app's own
 * colour comes from the `--app` variables in its index.css (see page.tsx).
 */

/** The 1136px column every section sits in. */
export const SITE_COLUMN = 'mx-auto w-full max-w-[1176px] px-5';
export const SITE_INK = 'text-[#121414]';

/** The main button of a public page, and the plain one next to it. */
export const SITE_BUTTON =
  'inline-flex h-[50px] items-center justify-center gap-2 rounded-[4px] px-8 text-[16px] font-semibold transition-[opacity,background-color] outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#121414]';

/** ProDesk's own page, and the apps that have one. */
export const prodeskSite = () => originUrl(PRODESK_ORIGINS.dashboard, '/');

/** The prices these pages quote. Undefined until they load; null where none is set. */
export function useSitePrices() {
  const trpc = useTRPC();
  return useQuery({ ...trpc.marketing.prices.queryOptions(), retry: false }).data;
}

/** The tab's title, and the section the address asks for ("/#pricing"), which the browser looks for before the page is drawn. */
export function usePublicPage(title: string) {
  useEffect(() => {
    const before = document.title;
    document.title = title;
    document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
    return () => {
      document.title = before;
    };
  }, [title]);
}

/** True while any of it is on screen, so nothing moves where nobody can see it. */
export function useInView(ref: RefObject<HTMLElement>) {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    if (!ref.current) return;
    const watch = new IntersectionObserver(([entry]) => setInView(!!entry?.isIntersecting));
    watch.observe(ref.current);
    return () => watch.disconnect();
  }, [ref]);
  return inView;
}

/** For people whose device asks for less movement: things wait for a click. */
export const prefersStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * A picture drawn at `width` × `height` and shrunk as one piece to the space
 * there is, so its text and edges keep their proportions on a phone.
 */
export function Fit({ width, height, className, children }: { width: number; height: number; className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => setScale(Math.min(1, el.clientWidth / width));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [width]);
  return (
    <div ref={box} className={cn('w-full', className)} style={{ maxWidth: width, height: height * scale }}>
      <div className="origin-top-left" style={{ width, height, transform: `scale(${scale})` }}>
        {children}
      </div>
    </div>
  );
}

/* ── Nav ─────────────────────────────────────────────────────────────────── */

export interface SiteLink {
  label: string;
  /** Left out for a page that has no design or text yet: listed, but plain text. */
  href?: string;
}

export function AppName({ app, className }: { app: ProdeskAppId; className?: string }) {
  return (
    <span className={cn('flex items-center gap-2.5 text-[20px] font-semibold tracking-[-0.01em]', className)}>
      <AppTile app={app} className="h-7 w-7" />
      {PRODESK_APPS[app].name}
      <span className="whitespace-nowrap text-[11px] font-medium uppercase tracking-[0.1em] text-[#8a8f8f] max-[389px]:hidden">by ProDesk</span>
    </span>
  );
}

export function AppNav({ app, links }: { app: ProdeskAppId; links: SiteLink[] }) {
  const [open, setOpen] = useState(false);
  return (
    <header className="relative z-20 bg-white">
      <div className="flex h-[68px] items-center justify-between gap-3 px-5 md:h-[72px] xl:px-14">
        <Link href="/" aria-label={`${PRODESK_APPS[app].name} home`} className="flex min-h-10 items-center">
          <AppName app={app} />
        </Link>
        <nav className="flex items-center gap-2 md:gap-3" aria-label="Main">
          <div className="mr-6 hidden items-center gap-8 text-[15px] text-[#4b4f4f] lg:flex">
            {links.map((l) => (
              <a key={l.label} href={l.href} className="transition-colors hover:text-[#121414]">
                {l.label}
              </a>
            ))}
          </div>
          <Link
            href="/login"
            className="hidden h-[42px] items-center rounded-[4px] border border-[#121414] px-5 text-[15px] font-semibold transition-colors hover:bg-[#f5f6f6] md:flex"
          >
            Log in
          </Link>
          <Link
            href="/signup"
            className="flex h-10 items-center whitespace-nowrap rounded-[4px] bg-[var(--app)] px-3.5 text-[15px] font-semibold text-white transition-colors hover:bg-[var(--app-dark)] md:h-[42px] md:px-5"
          >
            Start free
          </Link>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-label={open ? 'Close menu' : 'Open menu'}
            className="grid h-10 w-10 place-items-center rounded-[4px] border border-[#e2e4e5] lg:hidden"
          >
            {open ? <X className="h-[18px] w-[18px]" /> : <Menu className="h-[18px] w-[18px]" />}
          </button>
        </nav>
      </div>
      {open && (
        <div className="absolute inset-x-0 top-full border-t border-[#eef0f0] bg-white px-5 py-3 shadow-[0_16px_32px_-16px_rgba(0,0,0,.25)] lg:hidden">
          {links.map((l) => (
            <a key={l.label} href={l.href} onClick={() => setOpen(false)} className="flex h-12 items-center text-[16px] font-medium">
              {l.label}
            </a>
          ))}
          <Link href="/login" className="my-2 flex h-12 items-center justify-center rounded-[4px] border border-[#121414] text-[16px] font-semibold md:hidden">
            Log in
          </Link>
        </div>
      )}
    </header>
  );
}

/* ── Promo ───────────────────────────────────────────────────────────────── */

export interface Scene {
  caption: string;
  picture: ReactNode;
}
export interface Promo {
  /** The finished film, once there is one. Until then the scenes play instead. */
  film?: string;
  scenes: Scene[];
}

const SCENE_SECONDS = 5;
export const promoSeconds = (promo: Promo) => (promo.film ? 60 : promo.scenes.length * SCENE_SECONDS);

/** The dark panel with a play button. `playing` is held by the page, so its hero can start it too. */
export function PromoPanel({
  app,
  sub,
  promo,
  glow,
  playing,
  onPlaying,
}: {
  app: ProdeskAppId;
  sub: string;
  promo: Promo;
  /** Colour of the light behind the button. */
  glow: string;
  playing: boolean;
  onPlaying: (playing: boolean) => void;
}) {
  const [at, setAt] = useState(0);
  const { film, scenes } = promo;

  useEffect(() => {
    if (!playing || film) return;
    const next = setTimeout(() => {
      const last = at === scenes.length - 1;
      setAt(last ? 0 : at + 1);
      if (last) onPlaying(false);
    }, SCENE_SECONDS * 1000);
    return () => clearTimeout(next);
  }, [playing, film, at, scenes.length, onPlaying]);

  const stop = () => {
    setAt(0);
    onPlaying(false);
  };

  return (
    <div
      className="relative grid h-[300px] place-items-center overflow-hidden rounded-[20px] text-center text-white sm:h-[420px] md:rounded-[28px] lg:h-[600px]"
      style={{
        background: `radial-gradient(circle at 50% 48%, ${glow} 0%, transparent 46%), linear-gradient(155deg, #2d3131 0%, #171919 52%, #08090a 100%)`,
      }}
    >
      {!playing ? (
        <div className="px-6">
          <button
            type="button"
            onClick={() => onPlaying(true)}
            aria-label={`Watch ${PRODESK_APPS[app].name}`}
            className="mx-auto grid h-[72px] w-[72px] place-items-center rounded-full border border-white/40 bg-white/15 outline-none transition-colors hover:bg-white/25 focus-visible:ring-2 focus-visible:ring-white md:h-24 md:w-24"
          >
            <Play className="ml-1 h-6 w-6 md:h-7 md:w-7" fill="currentColor" strokeWidth={1} />
          </button>
          <p className="mt-5 text-[21px] font-semibold tracking-[-0.02em] md:text-[26px]">
            Watch {PRODESK_APPS[app].name} in {promoSeconds(promo)} seconds
          </p>
          <p className="mt-2 text-[14px] text-white/75 md:text-[15px]">{sub}</p>
        </div>
      ) : film ? (
        <video src={film} autoPlay controls playsInline onEnded={stop} className="absolute inset-0 h-full w-full object-contain" />
      ) : (
        <>
          <div key={at} className="flex w-full flex-col items-center px-5 duration-700 animate-in fade-in slide-in-from-bottom-3">
            {scenes[at]!.picture}
            <p aria-live="polite" className="mt-5 text-[19px] font-semibold tracking-[-0.02em] md:mt-9 md:text-[30px]">
              {scenes[at]!.caption}
            </p>
          </div>
          <button
            type="button"
            onClick={stop}
            aria-label="Stop"
            className="absolute right-3 top-3 grid h-10 w-10 place-items-center rounded-full text-white/70 hover:bg-white/10 hover:text-white md:right-5 md:top-5"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="absolute inset-x-5 bottom-5 flex gap-1.5 md:inset-x-10 md:bottom-8" aria-hidden>
            {scenes.map((s, i) => (
              <span key={s.caption} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/20">
                {i <= at && (
                  <span
                    className="block h-full origin-left rounded-full bg-white"
                    style={i === at ? { animation: `pd-fill ${SCENE_SECONDS}s linear both` } : undefined}
                  />
                )}
              </span>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/* ── Questions ───────────────────────────────────────────────────────────── */

export function Questions({ items }: { items: { q: string; a: string }[] }) {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <ul className="border-t border-[#e2e4e5]">
      {items.map(({ q, a }, i) => (
        <li key={q} className="border-b border-[#e2e4e5]">
          <h3>
            <button
              type="button"
              aria-expanded={open === i}
              onClick={() => setOpen(open === i ? null : i)}
              className="flex min-h-[70px] w-full items-center justify-between gap-5 text-left text-[17px] font-semibold leading-6 outline-none focus-visible:ring-2 focus-visible:ring-[var(--app)] md:text-[18px]"
            >
              {q}
              <Plus className={cn('h-5 w-5 shrink-0 text-[var(--app-text)] transition-transform', open === i && 'rotate-45')} strokeWidth={1.8} aria-hidden />
            </button>
          </h3>
          {open === i && <p className="-mt-2 max-w-[700px] pb-6 text-[15px] leading-6 text-[#5e6262] md:text-[16px]">{a}</p>}
        </li>
      ))}
    </ul>
  );
}

/* ── Footer ──────────────────────────────────────────────────────────────── */

export const SOCIALS: SiteLink[] = [{ label: 'Instagram' }, { label: 'LinkedIn' }, { label: 'X' }, { label: 'YouTube' }, { label: 'TikTok' }];

export const LEGAL: SiteLink[] = [
  { label: 'Terms', href: 'https://www.prodesk.com/legal/terms.html' },
  { label: 'Privacy', href: 'https://www.prodesk.com/legal/privacy.html' },
  { label: 'Cookies' },
];

export function SiteItem({ link, className }: { link: SiteLink; className?: string }) {
  if (!link.href) return <span className={className}>{link.label}</span>;
  return (
    <a href={link.href} className={cn(className, 'transition-colors hover:text-white')}>
      {link.label}
    </a>
  );
}

export function FooterColumns({ columns, className }: { columns: { title: string; links: SiteLink[] }[]; className?: string }) {
  return (
    <div className={cn('grid grid-cols-2 gap-x-4 gap-y-7 md:grid-cols-4', className)}>
      {columns.map((col) => (
        <div key={col.title}>
          <h3 className="text-[15px] font-medium leading-5">{col.title}</h3>
          <ul className="mt-2 lg:mt-2.5">
            {col.links.map((l) => (
              <li key={l.label}>
                <SiteItem link={l} className="flex min-h-[36px] items-center text-[14px] text-[#9a9f9f]" />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
