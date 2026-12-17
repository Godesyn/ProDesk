/** The lower half of Addey's public page: who it's for, what it costs, ProDesk, the footer. */
import { useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'wouter';
import { ArrowRight, Check } from '@shared/components/icons';
import { PRODESK_ORIGINS, originUrl } from '@shared/lib/origins';
import { cn, formatPrice } from '@shared/lib/utils';
import { AppTile, PRODESK_APPS } from '@shared/components/prodesk/app-tile';
import { ProdeskMark } from '@shared/components/prodesk/prodesk-logo';
import { JoinListForm } from '@shared/components/prodesk/site/join-list';
import {
  AppName,
  Fit,
  FooterColumns,
  LEGAL,
  SITE_BUTTON,
  SITE_COLUMN,
  SOCIALS,
  SiteItem,
  prodeskSite,
  type SiteLink,
} from '@shared/components/prodesk/site/parts';
import { Orb } from '@shared/components/prodesk/ui';
import { BLUE, Heading, SideHeading } from './headings';
import { DemoQr } from './pictures';

export const USES = ['Cafés & restaurants', 'Events', 'Retail & packaging', 'Real estate', 'Agencies', 'Gyms & studios', 'Schools', 'Pop-ups'];

/* ── Built for the people behind the print ───────────────────────────────── */

const CLIENTS = [
  { name: 'Harbour Café', colour: '#2fbdf5' },
  { name: 'Northside Gym', colour: '#5e4ab8' },
  { name: 'Lumen Realty', colour: '#c2410c' },
];
const CARDS = [
  { name: 'Sale', tilt: 'rotate-[5deg]' },
  { name: 'Menu', tilt: 'z-10 -mx-3' },
  { name: 'Event', tilt: 'z-20 -rotate-[5deg]' },
];

const AUDIENCES: { name: string; body: string; picture: ReactNode }[] = [
  {
    name: 'Marketing teams',
    body: 'Update every printed campaign from one dashboard.',
    picture: (
      <div className="flex">
        {CARDS.map(({ name, tilt }) => (
          <span
            key={name}
            className={cn('relative rounded-[12px] bg-[#f4efe8] p-3 text-center text-[12px] font-medium shadow-[0_10px_24px_-8px_rgba(0,0,0,.5)]', tilt)}
          >
            <DemoQr size={62} className="mb-1.5" />
            {name}
          </span>
        ))}
      </div>
    ),
  },
  {
    name: 'Agencies',
    body: 'Run codes for every client brand, billed per brand.',
    picture: (
      <div className="space-y-2.5">
        {CLIENTS.map((c) => (
          <p
            key={c.name}
            className="mx-auto flex h-[42px] w-fit items-center gap-2.5 rounded-full border border-white/20 bg-white/10 pl-2.5 pr-4 text-[15px] font-medium text-white"
          >
            <span className="h-[22px] w-[22px] rounded-full" style={{ background: c.colour }} /> {c.name}
          </p>
        ))}
      </div>
    ),
  },
  {
    name: 'Owners',
    body: 'Change the menu link at 7am. No reprint, no designer.',
    picture: (
      <div className="text-center text-white">
        <p className="text-[64px] font-semibold leading-none tracking-[-0.04em]">7:00</p>
        <p className="mt-5 inline-flex h-8 items-center gap-1.5 rounded-full bg-[#17323d] px-3.5 text-[13px] font-semibold">
          <Check className="h-3.5 w-3.5" strokeWidth={2.4} aria-hidden /> Menu link updated
        </p>
      </div>
    ),
  },
];

export function Audiences() {
  return (
    <section className="py-16 md:py-[120px]">
      <div className={SITE_COLUMN}>
        <Heading
          pill="Your brand in one place"
          title="Built for the people"
          grey="behind the print."
          split
          sub="Marketing teams, agencies and owners use Addey inside ProDesk — one login with every other tool their brand runs on."
        />
        <div className="mt-10 grid grid-cols-1 gap-4 md:mt-16 md:grid-cols-3 md:gap-5">
          {AUDIENCES.map((a) => (
            <article key={a.name} className="flex h-[360px] flex-col rounded-[24px] bg-[linear-gradient(180deg,#2d3132,#101212)] p-4 md:h-[400px]">
              <div className="grid flex-1 place-items-center" aria-hidden>
                {a.picture}
              </div>
              <div className="rounded-[16px] bg-[#e7e9e9] p-5">
                <h3 className="text-[18px] font-semibold tracking-[-0.01em]">{a.name}</h3>
                <p className="mt-1.5 min-h-[42px] text-[14.5px] leading-[21px] text-[#4b4f4f]">{a.body}</p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ── Pricing ─────────────────────────────────────────────────────────────── */

type Price = { amount: number; currency: string } | null | undefined;

export function Pricing({ code, campaign }: { code: Price; campaign: Price }) {
  const [codes, setCodes] = useState(3);
  const [campaigns, setCampaigns] = useState(1);
  const show = (p: Price) => (p ? formatPrice(p.amount, p.currency) : 'Per month');
  const total = code && campaign ? formatPrice(codes * code.amount + campaigns * campaign.amount, code.currency) : null;

  return (
    <section id="pricing" className="bg-[#f5f6f6] py-16 md:py-[120px]">
      <div className={SITE_COLUMN}>
        <Heading title="Build free." grey="Pay only when it’s live." split sub="No plans, no tiers, no minimums." />
        <div className="mt-10 grid grid-cols-1 gap-4 md:mt-16 md:grid-cols-3 md:gap-5">
          <PriceCard
            name="Building"
            price="Free"
            per="forever"
            points={['Unlimited drafts', 'QR designer', 'Bulk create']}
            className="border border-[#e2e4e5] bg-white"
            tick="text-[#0e7ca8]"
          />
          <PriceCard
            name="Live code"
            price={show(code)}
            per="per code / month"
            points={['Change destination any time', 'Analytics', 'Paused page when off']}
            className="bg-[linear-gradient(150deg,#39abe0,#176c92)] text-white shadow-[0_24px_40px_-18px_rgba(20,110,150,.6)]"
          />
          <PriceCard
            name="Live campaign"
            price={show(campaign)}
            per="per campaign / month"
            points={['Scheduled destinations', 'Fallback page', 'Its code included']}
            className="bg-[linear-gradient(150deg,#474b4c,#0f1111_70%)] text-white"
          />
        </div>
        {total && (
          <div className="mt-4 rounded-[22px] border border-[#e2e4e5] bg-white p-5 md:mt-5 md:p-8">
            <h3 className="text-[18px] font-semibold tracking-[-0.01em]">Work out your month</h3>
            <div className="mt-4 space-y-1">
              <Slider label="Live codes" max={40} value={codes} onChange={setCodes} />
              <Slider label="Live campaigns" max={20} value={campaigns} onChange={setCampaigns} />
            </div>
            <div className="mt-4 flex flex-col gap-4 border-t border-[#e2e4e5] pt-5 md:flex-row md:items-center">
              <p className="text-[15px] text-[#5e6262]" aria-live="polite">
                You’d pay
                <span className="text-[38px] font-semibold leading-[46px] tracking-[-0.03em] text-[#121414] max-md:block md:mx-3">{total}</span>
                / month · drafts free · prorated daily
              </p>
              <Link href="/signup" className={cn(SITE_BUTTON, BLUE, 'h-11 px-5 text-[15px] md:ml-auto')}>
                Start free
              </Link>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function PriceCard({
  name,
  price,
  per,
  points,
  className,
  tick,
}: {
  name: string;
  price: string;
  per: string;
  points: string[];
  className: string;
  tick?: string;
}) {
  return (
    <article className={cn('rounded-[22px] p-7 md:p-8', className)}>
      <h3 className="text-[11px] font-medium uppercase tracking-[0.1em] opacity-85">{name}</h3>
      <p className={cn('mt-3 font-semibold leading-[60px] tracking-[-0.04em]', price.length > 7 ? 'text-[36px]' : 'text-[60px]')}>{price}</p>
      <p className="mt-3 text-[14px] opacity-85">{per}</p>
      <ul className="mt-6 space-y-3 text-[15px]">
        {points.map((p) => (
          <li key={p} className="flex items-center gap-2.5">
            <Check className={cn('h-4 w-4 shrink-0', tick)} strokeWidth={2.4} aria-hidden /> {p}
          </li>
        ))}
      </ul>
    </article>
  );
}

function Slider({ label, max, value, onChange }: { label: string; max: number; value: number; onChange: (n: number) => void }) {
  return (
    <label className="flex items-center gap-4 text-[15px]">
      <span className="w-[112px] shrink-0 md:w-[148px]">{label}</span>
      <input
        type="range"
        min={0}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="site-slider h-10 min-w-0 flex-1"
        style={{ '--filled': `${(value / max) * 100}%` } as CSSProperties}
      />
      <span className="w-8 shrink-0 text-right font-semibold tabular-nums">{value}</span>
    </label>
  );
}

/* ── One login. Every business tool. ─────────────────────────────────────── */

export function InsideProdesk() {
  return (
    <section className="bg-[linear-gradient(100deg,#0a0b0b,#2d3132)] py-16 text-white md:py-[120px]">
      <div className={cn(SITE_COLUMN, 'grid grid-cols-1 items-center gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,632px)] lg:gap-10')}>
        <div>
          <SideHeading pill="Part of ProDesk" title="One login." grey="Every business tool." dark />
          <p className="mt-5 max-w-[430px] text-[17px] leading-[27px] text-white/80">
            Addey lives inside ProDesk — a desk of focused apps with one bill, one team and an AI Strategist that knows your brand.
          </p>
          <a href={prodeskSite()} className={cn(SITE_BUTTON, 'mt-6 bg-white text-[#121414] hover:opacity-90')}>
            About ProDesk <ArrowRight className="h-4 w-4" aria-hidden />
          </a>
        </div>
        <Fit width={632} height={400}>
          <DeskPicture />
        </Fit>
      </div>
    </section>
  );
}

const ROWS = [
  [140, 'Live'],
  [110, 'Live'],
  [160, 'Live'],
  [120, 'Draft'],
  [90, 'Draft'],
] as const;

function DeskPicture() {
  return (
    <div
      className="flex h-full gap-3 rounded-[26px] border border-white/15 bg-white/[.06] p-3.5 text-[#121414]"
      role="img"
      aria-label="Addey open in a window on a ProDesk desk, with the Strategist asking to switch the menu code to winter"
    >
      <div className="w-[52px] space-y-3 rounded-[14px] bg-white/10 p-2.5">
        <ProdeskTile className="h-8 w-8" />
        <AppTile app="addey" className="h-8 w-8" />
        <span className="block h-8 rounded-[8px] bg-white/10" />
        <span className="block h-8 rounded-[8px] bg-white/10" />
      </div>
      <div className="flex-1 rounded-[16px] bg-white p-4">
        <p className="flex items-center gap-2 text-[15px] font-semibold">
          <AppTile app="addey" className="h-5 w-5" /> Addey
          <span className="ml-auto flex gap-1.5">
            {[0, 1, 2].map((i) => (
              <span key={i} className="h-2 w-2 rounded-full bg-[#dcdfe0]" />
            ))}
          </span>
        </p>
        <div className="mt-3 space-y-3">
          {ROWS.map(([width, state], i) => (
            <div key={i} className="flex h-[48px] items-center gap-2.5 rounded-[10px] border border-[#e2e4e5] bg-[#f5f6f6] px-3">
              <span className="h-[26px] w-[26px] rounded-[5px] bg-[#121414]" />
              <span className="h-2 rounded-full bg-[#cdd1d1]" style={{ width }} />
              <span
                className={cn(
                  'ml-auto rounded-full px-2 py-[3px] text-[11.5px] font-semibold',
                  state === 'Live' ? 'bg-[#d3ecfa] text-[#0b5c82]' : 'bg-[#eceeee] text-[#5e6262]',
                )}
              >
                {state}
              </span>
            </div>
          ))}
        </div>
      </div>
      <div className="w-[150px] rounded-[16px] bg-white/10 p-3 text-white">
        <Orb className="h-7 w-7" />
        <p className="mt-3 text-[12.5px] font-semibold">Strategist</p>
        <p className="mt-2.5 rounded-[10px] bg-white/15 p-2.5 text-[11.5px] leading-[14px]">Switch the menu code to winter on 1 June?</p>
        <span className="mt-2.5 inline-flex h-[26px] items-center rounded-[7px] bg-[var(--app)] px-2.5 text-[11.5px] font-semibold">Confirm</span>
      </div>
    </div>
  );
}

const ProdeskTile = ({ className }: { className?: string }) => (
  <span className={cn('grid shrink-0 place-items-center rounded-[24%] bg-white', className)}>
    <span className="grid h-[68%] w-[68%] place-items-center rounded-[20%] bg-black text-white">
      <ProdeskMark className="w-[62%]" />
    </span>
  </span>
);

/* ── Footer ──────────────────────────────────────────────────────────────── */

const FOOTER: { title: string; links: SiteLink[] }[] = [
  {
    title: 'Product',
    links: [
      { label: 'How it works', href: '#how' },
      { label: 'QR designer', href: '#try' },
      { label: 'Campaigns', href: '#campaigns' },
      { label: 'Analytics', href: '#analytics' },
      { label: 'Pricing', href: '#pricing' },
      { label: 'What’s new' },
    ],
  },
  { title: 'Use cases', links: USES.slice(0, 5).map((label) => ({ label })) },
  {
    title: 'Resources',
    links: [
      { label: 'Help centre', href: '/support' },
      { label: 'QR print guide' },
      { label: 'Blog' },
      { label: 'Status' },
      { label: 'Contact support', href: '/support' },
    ],
  },
  {
    title: 'Company',
    links: [{ label: 'About ProDesk', href: prodeskSite() }, { label: 'Careers' }, { label: 'Partners' }, { label: 'Press kit' }],
  },
];

const FAMILY_SOON = ['verdict', 'brand-kit', 'services', 'shop'] as const;
const FAMILY_CHIP = 'inline-flex h-9 items-center gap-2 rounded-full px-3 text-[13.5px] font-medium';

export function Footer({ currency }: { currency?: string }) {
  return (
    <footer className="bg-[#121414] text-white">
      <div className={cn(SITE_COLUMN, 'pb-10 pt-12 md:pt-[72px]')}>
        <div className="grid grid-cols-1 gap-9 lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-12">
          <div>
            <AppName app="addey" />
            <p className="mt-5 max-w-[290px] text-[14.5px] leading-5 text-white/80">QR codes and short links you can change after they’re printed.</p>
            <p className="mb-3 mt-8 text-[11.5px] font-medium uppercase tracking-[0.1em] text-white/70">Product news, monthly</p>
            <JoinListForm list="news" button="Subscribe" thanks="Thanks — you’re on the list." tone="dark" />
            <div className="mt-4 flex flex-wrap gap-2">
              {[...SOCIALS, { label: 'Facebook' }].map((s) => (
                <SiteItem key={s.label} link={s} className="flex h-8 items-center rounded-full border border-white/25 px-3 text-[12.5px] text-white/80" />
              ))}
            </div>
          </div>
          <FooterColumns columns={FOOTER} />
        </div>

        <div className="mt-10 flex flex-col gap-5 rounded-[18px] border border-white/15 bg-white/[.03] p-5 md:p-6 lg:mt-12 lg:flex-row lg:items-center">
          <ProdeskTile className="h-9 w-9" />
          <div className="lg:w-[410px]">
            <p className="text-[15.5px] font-semibold">Addey is part of ProDesk</p>
            <p className="mt-1 text-[13.5px] leading-5 text-white/70">One login, one bill and one Strategist for every business app.</p>
          </div>
          <div className="flex flex-1 flex-wrap justify-center gap-2">
            <span className={cn(FAMILY_CHIP, 'border border-[#1f6d8c] bg-[#14323f] pl-1.5')}>
              <AppTile app="addey" className="h-5 w-5" /> Addey
            </span>
            <a href={originUrl(PRODESK_ORIGINS.signatures, '/')} className={cn(FAMILY_CHIP, 'bg-white/10 pl-1.5 transition-colors hover:bg-white/20')}>
              <AppTile app="sigkitt" className="h-5 w-5" /> SigKitt
            </a>
            {FAMILY_SOON.map((app) => (
              <span key={app} className={cn(FAMILY_CHIP, 'bg-white/10')}>
                {PRODESK_APPS[app].name} <span className="text-[11px] text-white/60">Soon</span>
              </span>
            ))}
          </div>
          <a href={prodeskSite()} className={cn(SITE_BUTTON, 'h-[42px] bg-white px-5 text-[#121414] hover:opacity-90')}>
            prodesk.com <ArrowRight className="h-4 w-4" aria-hidden />
          </a>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-white/10 pt-6 text-[13.5px] text-white/70 md:flex-row md:items-center md:justify-between">
          <p>© {new Date().getFullYear()} ProDesk. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-x-6">
            {[...LEGAL, { label: 'Acceptable use' }].map((l) => (
              <SiteItem key={l.label} link={l} className="flex min-h-9 items-center" />
            ))}
            <span>English{currency && ` · ${currency}`}</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
