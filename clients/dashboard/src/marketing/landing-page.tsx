import { useState, type ReactNode } from 'react';
import { Link } from 'wouter';
import { ArrowRight, LayoutGrid, Menu, Repeat1, Sparkles, X } from '@shared/components/icons';
import { PRODESK_ORIGINS, originUrl } from '@shared/lib/origins';
import { cn, formatPrice } from '@shared/lib/utils';
import { ProdeskLogo, ProdeskMark } from '@shared/components/prodesk/prodesk-logo';
import { AppTile, PRODESK_APPS, type ProdeskAppId } from '@shared/components/prodesk/app-tile';
import { StyledQr } from '@shared/components/prodesk/styled-qr';
import { Backdrop } from '@shared/components/prodesk/site/backdrop';
import { DeskPreview } from './desk-preview';
import { JoinListForm } from '@shared/components/prodesk/site/join-list';
import { FooterColumns, LEGAL, SOCIALS, SiteItem, useSitePrices, usePublicPage, type SiteLink } from '@shared/components/prodesk/site/parts';

/** Side padding + the 1136px column every section below the nav shares. */
const COLUMN = 'mx-auto w-full max-w-[1168px] px-4 md:px-6 xl:max-w-[1136px] xl:px-0';

const NAV_LINKS = [
  { href: '#apps', label: 'Apps' },
  { href: '#strategist', label: 'Strategist' },
  { href: '#why', label: 'Why ProDesk' },
];

/**
 * Where "Explore <app>" goes: the app's own site. Without a configured address
 * (local dev) it falls back to sign-up with that app picked.
 */
function appHref(app: 'addey' | 'sigkitt'): string {
  const host = app === 'addey' ? PRODESK_ORIGINS.links : PRODESK_ORIGINS.signatures;
  return host ? originUrl(host, '/') : `/signup?app=${app}`;
}

export function LandingPage() {
  usePublicPage('ProDesk — Good work starts with a clear desk');

  return (
    <div
      className="min-h-screen bg-white text-[#0a0a0a] antialiased"
      style={{ fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif" }}
    >
      <Nav />
      <main>
        <Hero />
        <Why />
        <Apps />
        <ClosingCta />
      </main>
      <Footer />
    </div>
  );
}

/* ── Nav ─────────────────────────────────────────────────────────────────── */

function Nav() {
  const [open, setOpen] = useState(false);
  return (
    <header className="relative z-20 bg-white">
      <div className="flex h-[60px] items-center justify-between px-4 md:h-[72px] md:px-6 xl:px-14">
        <Link href="/" aria-label="ProDesk home">
          <ProdeskLogo className="h-[25px] w-auto" />
        </Link>
        <nav className="flex items-center gap-2 md:gap-4" aria-label="Main">
          <div className="mr-5 hidden items-center gap-10 text-[14px] lg:flex">
            {NAV_LINKS.map((l) => (
              <a key={l.href} href={l.href} className="hover:opacity-60">
                {l.label}
              </a>
            ))}
          </div>
          <Link
            href="/login"
            className="hidden h-11 w-[143px] items-center justify-center rounded-[4px] border border-[#0a0a0a] text-[16px] font-medium transition-colors hover:bg-[#f5f6f6] md:flex"
          >
            Log in
          </Link>
          <Link
            href="/signup"
            className="flex h-9 items-center justify-center rounded-[8px] bg-[#0a0a0a] px-[14px] text-[14px] font-medium text-white transition-opacity hover:opacity-85 md:h-11 md:w-[143px] md:rounded-[4px] md:px-0 md:text-[16px]"
          >
            Get Started
          </Link>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-label={open ? 'Close menu' : 'Open menu'}
            className="grid h-9 w-9 place-items-center rounded-[8px] border border-[#e6e9e9] lg:hidden"
          >
            {open ? <X className="h-[18px] w-[18px]" /> : <Menu className="h-[18px] w-[18px]" />}
          </button>
        </nav>
      </div>
      {open && (
        <div className="absolute inset-x-0 top-full border-t border-[#eef0f0] bg-white px-4 py-3 shadow-[0_16px_32px_-16px_rgba(0,0,0,.25)] md:px-6 lg:hidden">
          {NAV_LINKS.map((l) => (
            <a
              key={l.href}
              href={l.href}
              onClick={() => setOpen(false)}
              className="flex h-12 items-center text-[16px] font-medium"
            >
              {l.label}
            </a>
          ))}
          <Link
            href="/login"
            className="my-2 flex h-12 items-center justify-center rounded-[6px] border border-[#0a0a0a] text-[16px] font-medium md:hidden"
          >
            Log in
          </Link>
        </div>
      )}
    </header>
  );
}

/* ── Hero ────────────────────────────────────────────────────────────────── */

function Hero() {
  return (
    <section className="relative overflow-hidden bg-[#080808] text-white">
      <Backdrop variant="hero" />
      <div className={cn(COLUMN, 'relative pt-11 text-center md:pt-24')}>
        <h1 className="mx-auto max-w-[940px] text-[40px] font-medium leading-[44px] tracking-[-0.035em] md:text-[64px] md:leading-[70px] lg:text-[88px] lg:leading-[92px] lg:tracking-[-0.03em]">
          Good work starts with a clear desk.
        </h1>
        <p className="mx-auto mt-4 max-w-[690px] text-[16px] leading-6 text-[#a3a6a6] md:mt-8 md:text-[19.5px] md:leading-[24.5px] md:tracking-[-0.005em]">
          ProDesk keeps your brand, people and tools organised in one place — focused apps and an AI
          Strategist that knows your brand. We’re opening it one app at a time, starting with Addey
          and SigKitt.
        </p>
        <div className="mt-4 flex flex-col justify-center gap-2.5 md:mt-8 md:flex-row md:gap-4">
          <Link
            href="/signup"
            className="flex h-[54px] items-center justify-center rounded-[4px] bg-white text-[17px] font-medium text-[#10202a] transition-opacity hover:opacity-90 md:w-[230px]"
          >
            Start free
          </Link>
          <a
            href="#coming-soon"
            className="flex h-[54px] items-center justify-center rounded-[4px] border border-white/60 bg-[#2a2b2b] px-[18px] text-[17px] font-medium transition-colors hover:bg-[#3a3b3b]"
          >
            Get early access to what’s next
          </a>
        </div>
        <DeskPreview className="mt-12 block h-auto w-full md:mt-[78px]" />
      </div>
    </section>
  );
}

/* ── Why ProDesk ─────────────────────────────────────────────────────────── */

const REASONS: { id?: string; icon: ReactNode; title: string; body: string }[] = [
  {
    icon: <LayoutGrid className="h-[22px] w-[22px]" strokeWidth={1.4} />,
    title: 'Apps that do one job well',
    body: 'Each app is small, fast and focused. Add only what you need — they open in windows on your desk.',
  },
  {
    icon: <Repeat1 className="h-[22px] w-[22px]" strokeWidth={1.4} />,
    title: 'One login, one bill, one team',
    body: 'Every app shares your brand, your people and a single invoice. Switch brands in a click.',
  },
  {
    id: 'strategist',
    icon: <Sparkles className="h-[22px] w-[22px]" strokeWidth={1.4} />,
    title: 'A Strategist just for you',
    body: 'Your AI assistant works across every app — ask, plan and get things done. It always asks before executing.',
  },
];

function Why() {
  return (
    <section id="why" className="scroll-mt-4 pb-14 pt-14 md:pb-[84px] md:pt-[122px]">
      <div className={COLUMN}>
        <div className="text-center">
          <span className="inline-flex h-7 items-center rounded-full bg-[#ebecec] px-[13px] text-[13px] text-[#4b4f4f]">
            Your brand in one place
          </span>
          <h2 className="mt-4 text-[30px] font-semibold leading-[36px] tracking-[-0.04em] md:text-[54px] md:leading-[58px]">
            Every tool has a purpose.
            <br />
            <span className="text-[#999c9c]">Every purpose has a place.</span>
          </h2>
          <p className="mx-auto mt-4 max-w-[330px] text-[16px] leading-6 text-[#6c7272] md:max-w-none md:text-[18px] md:text-[#8a8f8f]">
            Every ProDesk app shares the same login, team, bill and assistant.
          </p>
        </div>
        <AppMap />
        <div className="mt-5 grid gap-3 md:mt-[72px] md:grid-cols-3 md:gap-5 xl:gap-9">
          {REASONS.map((r) => (
            <article
              key={r.title}
              id={r.id}
              className="scroll-mt-8 rounded-[20px] border border-[#e6e8e8] px-[18px] pb-7 pt-[29px]"
            >
              <span className="grid h-[47px] w-[47px] place-items-center rounded-[7px] bg-[#141515] text-white">
                {r.icon}
              </span>
              <h3 className="mt-7 text-[20px] font-semibold leading-7 tracking-[-0.02em] md:text-[23px]">
                {r.title}
              </h3>
              <p className="mt-2 text-[15px] leading-[18px] text-[#8a8f8f] md:text-[16.5px] md:leading-5">
                {r.body}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Where each app sits around the logo, in a 570 × 290 picture. */
const MAP_POINTS: { app: ProdeskAppId; x: number; y: number }[] = [
  { app: 'addey', x: 66, y: 34 },
  { app: 'sigkitt', x: 527, y: 33 },
  { app: 'verdict', x: 46, y: 186 },
  { app: 'shop', x: 527, y: 185 },
  { app: 'services', x: 204, y: 247 },
  { app: 'brand-kit', x: 373, y: 247 },
];
const MAP_CENTRE = { x: 278, y: 113 };
const pctX = (x: number) => `${(x / 570) * 100}%`;
const pctY = (y: number) => `${(y / 290) * 100}%`;

function AppMap() {
  const [shown, setShown] = useState<ProdeskAppId>('addey');
  return (
    <div className="relative mx-auto mt-5 aspect-[570/290] w-full max-w-[330px] md:mt-[58px] md:max-w-[570px]">
      <svg viewBox="0 0 570 290" className="absolute inset-0 h-full w-full" aria-hidden>
        {MAP_POINTS.map((p) => (
          <line
            key={p.app}
            x1={MAP_CENTRE.x}
            y1={MAP_CENTRE.y}
            x2={p.x}
            y2={p.y}
            stroke="#e6e8e8"
            strokeWidth="1.5"
          />
        ))}
      </svg>
      <span
        className="absolute grid aspect-square w-[14%] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-[6px] bg-black text-white"
        style={{ left: pctX(MAP_CENTRE.x), top: pctY(MAP_CENTRE.y) }}
      >
        <ProdeskMark className="w-[62%]" />
      </span>
      {MAP_POINTS.map((p) => (
        <span
          key={p.app}
          onMouseEnter={() => setShown(p.app)}
          onMouseLeave={() => setShown('addey')}
          className="absolute w-[10.5%] -translate-x-1/2"
          style={{ left: pctX(p.x), top: pctY(p.y - 30) }}
        >
          <AppTile app={p.app} className="aspect-square w-full" />
          <span
            className={cn(
              'absolute left-1/2 top-full mt-1 -translate-x-1/2 whitespace-nowrap text-[9px] text-[#6c9ab0] transition-opacity md:mt-2 md:text-[15px]',
              shown === p.app ? 'opacity-100' : 'opacity-0',
            )}
          >
            {PRODESK_APPS[p.app].name}
          </span>
        </span>
      ))}
    </div>
  );
}

/* ── Apps ────────────────────────────────────────────────────────────────── */

function Apps() {
  // Until the prices load (or if none is set) the sentence still reads
  // properly, just without a number.
  const prices = useSitePrices();
  const code = prices?.addeyLiveCode;
  const person = prices?.sigkittPerson;

  return (
    <section id="apps" className="scroll-mt-0 bg-[#f5f5f5] py-12 md:py-[112px]">
      <div className={cn(COLUMN, 'grid gap-4 md:gap-6 lg:grid-cols-2')}>
        <LiveApp
          app="addey"
          wash="linear-gradient(135deg, #eff9fe 0%, #fafdff 45%, #ffffff 100%)"
          text={`QR codes and short links you can change after they’re printed. ${
            code
              ? `Free to build, ${formatPrice(code.amount, code.currency)} per live code.`
              : 'Free to build — pay only for live codes.'
          }`}
          art={<StyledQr className="w-[130px] md:w-[150px]" />}
        />
        <LiveApp
          app="sigkitt"
          wash="linear-gradient(135deg, #f5effe 0%, #fcfaff 45%, #ffffff 100%)"
          text={`On-brand email signatures for your whole team. ${
            person
              ? `Free to design, ${formatPrice(person.amount, person.currency)} per person / month.`
              : 'Free to design — pay only for people using one.'
          }`}
          art={<SignatureCard />}
        />
        <ComingSoon />
      </div>
    </section>
  );
}

function LiveApp({
  app,
  wash,
  text,
  art,
}: {
  app: 'addey' | 'sigkitt';
  wash: string;
  text: string;
  art: ReactNode;
}) {
  const info = PRODESK_APPS[app];
  return (
    <article
      className="flex flex-col rounded-[22px] px-[18px] pb-8 pt-[22px] sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-9 sm:py-[72px] lg:min-h-[418px] lg:gap-4 lg:py-0 lg:pr-6"
      style={{ background: wash }}
    >
      <div className="sm:max-w-[292px]">
        <span className="inline-flex h-[22px] items-center gap-1.5 rounded-full bg-[#e4f5ea] px-2 text-[13px] text-[#3c7a52]">
          <span className="h-[9px] w-[9px] rounded-full bg-[#3c8a56]" />
          Live now
        </span>
        <div className="mt-6 flex items-center gap-5 md:mt-7">
          <AppTile app={app} className="h-[59px] w-[59px]" />
          <div>
            <h3 className="text-[28px] font-semibold leading-8 tracking-[-0.03em] md:text-[36px] md:leading-[38px]">
              {info.name}
            </h3>
            <p className="text-[16px] leading-6 text-[#8a8f8f] md:text-[18px]">{info.kind}</p>
          </div>
        </div>
        <p className="mt-4 text-[15.5px] leading-[18px] text-[#8a8f8f] md:text-[18px] md:leading-[22px]">
          {text}
        </p>
        <a
          href={appHref(app)}
          className="mt-6 inline-flex h-12 items-center gap-1.5 rounded-[4px] px-5 text-[15.5px] font-medium text-white transition-opacity hover:opacity-90 sm:h-[54px] sm:text-[17px]"
          style={{ background: info.colour }}
        >
          Explore {info.name}
          <ArrowRight className="h-4 w-4" strokeWidth={2} />
        </a>
      </div>
      <div className="mt-7 grid place-items-center sm:mt-0 lg:flex-1">{art}</div>
    </article>
  );
}

function SignatureCard() {
  const violet = PRODESK_APPS.sigkitt.colour;
  return (
    <div
      className="w-[230px] rounded-[14px] bg-white px-3.5 py-3.5 shadow-[0_14px_34px_-8px_rgba(46,22,78,.22)] lg:w-[192px]"
      role="img"
      aria-label="An email signature for Mia Kendall, Marketing Lead at Harbour Café"
    >
      <p className="text-[15px] font-semibold leading-5">Mia Kendall</p>
      <p className="mt-0.5 whitespace-nowrap text-[11px] leading-4 text-[#4b4f4f]">
        Marketing Lead · Harbour Café
      </p>
      <span className="mt-1.5 block h-[2.5px] w-9 rounded-full" style={{ background: violet }} />
      <p className="mt-1.5 text-[11px] leading-4" style={{ color: violet }}>
        harbourcafe.com.au
      </p>
      <p
        className="mt-1.5 rounded-[7px] px-2.5 py-1.5 text-[11px] font-semibold leading-4 text-white"
        style={{ background: `linear-gradient(90deg, #2e164e, ${violet})` }}
      >
        Spring menu is here →
      </p>
    </div>
  );
}

const COMING_SOON = ['verdict', 'services', 'brand-kit', 'shop', 'squeeze'] as const;

function ComingSoon() {
  const [picked, setPicked] = useState<(typeof COMING_SOON)[number]>();
  const info = picked && PRODESK_APPS[picked];
  return (
    <article
      id="coming-soon"
      className="scroll-mt-8 rounded-[22px] bg-white px-[18px] py-[18px] lg:col-span-2 lg:pb-9 lg:pl-[26px] lg:pr-10 lg:pt-[22px]"
    >
      <span className="inline-flex h-[26px] items-center rounded-[9px] bg-[#ebecec] px-2.5 text-[13px] text-[#6c7272]">
        Coming soon
      </span>
      <div className="mt-4 grid gap-6 lg:grid-cols-[1fr_431px] lg:items-center lg:gap-4">
        <div className="flex flex-wrap justify-around gap-y-4 lg:flex-nowrap">
          {COMING_SOON.map((app) => (
            <button
              key={app}
              type="button"
              onClick={() => setPicked(app === picked ? undefined : app)}
              aria-pressed={app === picked}
              className="group flex w-1/3 flex-col items-center text-center lg:w-[125px]"
            >
              <AppTile
                app={app}
                className={cn(
                  'h-12 w-12 transition-transform group-hover:-translate-y-0.5 lg:h-[61px] lg:w-[61px]',
                  app === picked && 'ring-2 ring-[#0a0a0a] ring-offset-2',
                )}
              />
              <span className="mt-2 text-[14.5px] font-semibold leading-5 lg:text-[15.5px]">
                {PRODESK_APPS[app].name}
              </span>
              <span className="text-[13px] leading-5 text-[#8a8f8f]">{PRODESK_APPS[app].kind}</span>
            </button>
          ))}
        </div>
        <div>
          <p className="mb-3 min-h-6 text-[15px] leading-6 text-[#8a8f8f]" aria-live="polite">
            {info ? (
              <>
                <span className="font-medium text-[#0a0a0a]">{info.name}.</span> {info.blurb}
              </>
            ) : (
              'Tap an app to see what it does.'
            )}
          </p>
          <JoinListForm
            list="apps"
            app={picked}
            button="Notify me"
            thanks="Thanks — we’ll email you when it opens."
            tone="light"
          />
        </div>
      </div>
    </article>
  );
}

/* ── Closing call to action ──────────────────────────────────────────────── */

function ClosingCta() {
  return (
    <section className="relative overflow-hidden bg-[#080808] text-center text-white">
      <Backdrop variant="closing" strips />
      <div className={cn(COLUMN, 'relative pb-[92px] pt-[72px] md:pb-[130px] md:pt-[132px]')}>
        <h2 className="text-[32px] font-semibold leading-[38px] tracking-[-0.03em] md:text-[62px] md:leading-[72px]">
          A stronger foundation
          <br />
          <span className="text-[#868989]">for smarter work.</span>
        </h2>
        <Link
          href="/signup"
          className="mt-6 inline-flex h-[54px] w-[264px] items-center justify-center rounded-[4px] bg-white text-[17px] font-semibold text-[#0a0a0a] transition-opacity hover:opacity-90 md:mt-7"
        >
          Start free
        </Link>
      </div>
    </section>
  );
}

/* ── Footer ──────────────────────────────────────────────────────────────── */

/**
 * A link without an `href` is a page that has no design or text yet. It is
 * listed, as in the design, but is plain text until the page exists.
 */
const FOOTER: { title: string; links: SiteLink[] }[] = [
  {
    title: 'Apps',
    links: [
      { label: 'Addey · Links & QR', href: appHref('addey') },
      { label: 'SigKitt · Email signatures', href: appHref('sigkitt') },
      { label: 'Verdict · Reviews', href: '#coming-soon' },
      { label: 'Brand kit · assets', href: '#coming-soon' },
      { label: 'All apps', href: '#apps' },
    ],
  },
  {
    title: 'Features',
    links: [
      { label: 'Brand space' },
      { label: 'Teams & roles' },
      { label: 'Billing' },
      { label: 'Security' },
    ],
  },
  {
    title: 'Resources',
    links: [
      { label: 'Help centre', href: '/support' },
      { label: 'Blog' },
      { label: 'Roadmap' },
      { label: 'Contact' },
    ],
  },
  {
    title: 'Company',
    links: [{ label: 'About' }, { label: 'Careers' }, { label: 'Partners' }, { label: 'Press' }],
  },
];

function Footer() {
  return (
    <footer className="bg-[#0a0b0b] text-white">
      <div className={cn(COLUMN, 'pb-7 pt-10 md:pt-[60px]')}>
        <div className="grid gap-9 lg:grid-cols-[284px_1fr] lg:gap-9">
          <div>
            <ProdeskLogo className="h-[25px] w-auto" />
            <p className="mt-6 max-w-[330px] text-[15px] leading-[19px] text-[#8a8f8f] lg:max-w-[250px]">
              Focused business apps and an AI Strategist, all in one desk.
            </p>
            <p className="mb-2 mt-7 text-[14.5px]">Let’s stay in touch</p>
            <JoinListForm
              list="news"
              button="Subscribe"
              thanks="Thanks — you’re on the list."
              tone="dark"
            />
            <div className="mt-[22px] flex flex-wrap gap-2 lg:gap-x-[11px] lg:gap-y-3">
              {SOCIALS.map((s) => (
                <SiteItem
                  key={s.label}
                  link={s}
                  className="flex h-8 items-center rounded-full border border-white/40 px-3.5 text-[13px] text-[#a3a6a6] lg:border-white/10"
                />
              ))}
            </div>
          </div>
          <FooterColumns columns={FOOTER} className="lg:pt-3" />
        </div>
        <div className="mt-9 flex flex-col gap-3 border-t border-white/[.07] pt-5 text-[13px] text-[#8a8f8f] md:flex-row md:items-center md:justify-between">
          <p>© {new Date().getFullYear()} ProDesk. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-x-[18px] gap-y-2">
            {LEGAL.map((l) => (
              <SiteItem key={l.label} link={l} />
            ))}
            <span>English (US)</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
