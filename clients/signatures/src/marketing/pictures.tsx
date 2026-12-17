/** The pictures on SigKitt's public page. Signatures in them are drawn by the real signature maker. */
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, ArrowUp, Check, Sparkles } from '@shared/components/icons';
import { BLANK, type TemplateId } from '@server/modules/signatures/content';
import type { SignatureData } from '@shared/signatures';
import { AppTile } from '@shared/components/prodesk/app-tile';
import { Orb } from '@shared/components/prodesk/ui';
import { cn } from '@shared/lib/utils';
import { Drawn, Thumb } from '../app/parts/drawn';

/** SigKitt's violet, as text on white. */
export const VIOLET = 'text-[#7443c4]';
export const PALE_VIOLET = 'text-[#c4a6f2]';

/** A square photo with someone's initials on it, until they add their own. */
export function initialsPhoto(name: string, colour: string): string {
  const initials = name
    .split(/\s+/)
    .map((word) => [...word.replace(/[^\p{L}\p{N}]/gu, '')][0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160"><rect width="160" height="160" fill="${colour}"/><text x="80" y="80" dy=".35em" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="58" font-weight="700" fill="#fff">${initials}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** Someone at the café every picture is about. */
export function harbour(template: TemplateId, colour: string, who = { name: 'Michael Kent', title: 'Marketing Lead' }): SignatureData {
  const first = who.name.split(' ')[0]!.toLowerCase();
  return {
    ...BLANK,
    fullName: who.name,
    jobTitle: who.title,
    company: 'Harbour Café',
    email: `${first}@harbourcafe.com.au`,
    phone: '+61 412 555 019',
    website: 'https://harbourcafe.com.au',
    address: '12 Wharf St, Sydney NSW',
    linkedin: 'https://linkedin.com/company/harbourcafe',
    instagram: 'https://instagram.com/harbourcafe',
    facebook: 'https://facebook.com/harbourcafe',
    template,
    theme: 'light',
    primaryColor: colour,
    secondaryColor: '#5e6262',
    barColor: colour,
    barTextColor: '#ffffff',
    brandTagline: 'GOOD FOOD, BY THE WATER',
    photoUrl: initialsPhoto(who.name, colour),
    showPhoto: template !== 'minimal' && template !== 'brandedcard',
    photoShape: 'circle',
    imageCardWidth: 520,
  };
}

/** Its children at their own size, made smaller (never bigger) when the space is narrower, as on a phone. */
export function Shrink({ children, className }: { children: ReactNode; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<{ scale: number; height: number }>();
  useLayoutEffect(() => {
    const measure = () => {
      const scale = Math.min(1, box.current!.clientWidth / Math.max(1, inner.current!.offsetWidth));
      setFit({ scale, height: inner.current!.offsetHeight * scale });
    };
    const watch = new ResizeObserver(measure);
    watch.observe(box.current!);
    watch.observe(inner.current!);
    return () => watch.disconnect();
  }, []);
  return (
    <div ref={box} className={cn('w-full overflow-hidden', className)} style={{ height: fit?.height }}>
      <div ref={inner} className="w-max origin-top-left" style={{ transform: fit && `scale(${fit.scale})` }}>
        {children}
      </div>
    </div>
  );
}

/** A window of an email app, with a message in it. */
export function MailWindow({
  title,
  to = 'Jordan Lee',
  subject,
  dark,
  className,
  children,
}: {
  title: string;
  to?: string;
  subject?: string;
  dark?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'overflow-hidden rounded-[14px] border text-[13px] leading-5 shadow-[0_24px_60px_-28px_rgba(64,30,120,.35)]',
        dark ? 'border-[#34343a] bg-[#18181b] text-[#e4e4e7]' : 'border-[#e6e3ee] bg-white text-[#2b2f2f]',
        className,
      )}
    >
      <div className={cn('flex h-10 items-center gap-2 border-b px-4', dark ? 'border-[#2c2c30] bg-[#202024]' : 'border-[#efedf3] bg-[#faf9fb]')}>
        {[0, 1, 2].map((i) => (
          <span key={i} className={cn('h-2.5 w-2.5 rounded-full', dark ? 'bg-[#3f3f46]' : 'bg-[#dedde2]')} />
        ))}
        <span className={cn('ml-2 truncate text-[12.5px] font-medium', dark ? 'text-[#a1a1aa]' : 'text-[#5e6262]')}>{title}</span>
      </div>
      {subject && (
        <div className={cn('space-y-1 border-b px-5 py-3 text-[12.5px]', dark ? 'border-[#2c2c30]' : 'border-[#efedf3]')}>
          <p>
            <span className={dark ? 'text-[#a1a1aa]' : 'text-[#6c7272]'}>To:</span> <b className="font-semibold">{to}</b>
          </p>
          <p>
            <span className={dark ? 'text-[#a1a1aa]' : 'text-[#6c7272]'}>Subject:</span> <b className="font-semibold">{subject}</b>
          </p>
        </div>
      )}
      <div className="px-4 py-4 sm:px-5">{children}</div>
    </div>
  );
}

/** The banner a campaign puts under every signature. */
export function SpringBanner({ className }: { className?: string }) {
  return (
    <div
      className={cn('flex max-w-[600px] items-center justify-between gap-3 rounded-[8px] px-4 py-3 text-white', className)}
      style={{ background: 'linear-gradient(100deg, #2e1a55 0%, #5a2f9c 55%, #8855cf 100%)' }}
    >
      <span className="min-w-0">
        <span className="block text-[12.5px] font-semibold leading-4">Spring menu is here</span>
        <span className="block truncate text-[10.5px] leading-4 text-white/75">Book a table this week · 2-for-1 coffees</span>
      </span>
      <span className="flex h-6 shrink-0 items-center gap-1 rounded-[5px] bg-white px-2.5 text-[10.5px] font-semibold text-[#2e1a55]">
        Book now <ArrowRight className="h-3 w-3" aria-hidden />
      </span>
    </div>
  );
}

const Floating = ({ className, children }: { className?: string; children: ReactNode }) => (
  <div className={cn('absolute rounded-[14px] bg-white px-4 py-3 shadow-[0_18px_44px_-18px_rgba(64,30,120,.35)]', className)}>{children}</div>
);

/** The hero: an email going out with the signature and a banner under it. Drawn at 600 × 630. */
export function HeroPicture() {
  return (
    <div className="relative h-[630px] w-[600px]" role="img" aria-label="An email signed by Michael Kent of Harbour Café, with the Spring menu banner under it">
      <MailWindow title="New message" subject="Tasting on Friday?" className="absolute left-0 top-[56px] w-[540px]">
        <p>Hi Jordan,</p>
        <p className="mt-3">Friday at 3pm works for the tasting. I'll bring the new spring menu.</p>
        <p className="mt-3">Best,</p>
        <Drawn data={harbour('classic', '#8855cf')} className="mt-4" />
        <SpringBanner className="mt-4" />
      </MailWindow>
      <Floating className="right-0 top-0">
        <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#6c7272]">Clicks this month</p>
        <p className="mt-0.5 text-[28px] font-semibold leading-8 tracking-[-0.02em]">1,906</p>
      </Floating>
      <Floating className="bottom-0 right-0 flex items-center gap-3">
        <AppTile app="sigkitt" className="h-8 w-8" />
        <span>
          <span className="block text-[13px] font-semibold">12 of 15 installed</span>
          <span className="block text-[12px] text-[#6c7272]">Marketing · Kitchen · Front of house</span>
        </span>
      </Floating>
    </div>
  );
}

/* ── The Strategist ──────────────────────────────────────────────────────── */

const OPTIONS: { template: TemplateId; colour: string }[] = [
  { template: 'brandedcard', colour: '#0f4c5c' },
  { template: 'classic', colour: '#b42318' },
  { template: 'imagecard', colour: '#0f4c5c' },
];

/** A chat with the Strategist, as it looks inside ProDesk. */
export function StrategistChat() {
  return (
    <div
      className="rounded-[22px] border border-white/15 bg-white/[.08] p-4 text-white backdrop-blur md:p-5"
      role="img"
      aria-label="The Strategist designs three Christmas signatures for Front of house and applies one"
    >
      <div className="flex items-center gap-3">
        <Orb tone="sigkitt" className="h-9 w-9" />
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-semibold">Strategist</span>
          <span className="block truncate text-[12px] text-white/60">Knows everything about Harbour Café</span>
        </span>
        <span className="flex h-7 items-center gap-1.5 rounded-full bg-white/10 px-2.5 text-[12px] font-medium">
          <AppTile app="sigkitt" className="h-4 w-4" /> SigKitt
        </span>
      </div>
      <p className="ml-auto mt-4 w-fit max-w-[88%] rounded-[14px] bg-white px-3.5 py-2.5 text-[13px] leading-[18px] text-[#121414]">
        Make Christmas signatures for front of house and add the bookings banner.
      </p>
      <div className="mt-3 rounded-[16px] bg-white/[.07] p-3">
        <p className="text-[13px] text-white/85">Here are 3 options using your Harbour Café brand:</p>
        <div className="mt-2.5 grid grid-cols-3 gap-2">
          {OPTIONS.map((o, i) => (
            <span key={o.template} className={cn('block rounded-[10px] bg-white', i === 0 && 'ring-2 ring-[#a77ff0]')}>
              <Thumb data={{ ...harbour(o.template, o.colour), showPhoto: o.template !== 'brandedcard' }} width={480} className="h-[78px]" />
            </span>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <span className="flex h-8 items-center rounded-[7px] bg-[#121414] px-3 text-[12.5px] font-semibold">Apply to Front of house (5)</span>
          <span className="flex h-8 items-center rounded-[7px] border border-white/25 px-3 text-[12.5px] font-semibold">Refine</span>
        </div>
      </div>
      <p className="mt-3 flex items-center gap-2 rounded-[12px] bg-white/[.07] px-3.5 py-2.5 text-[12.5px] text-white/85">
        <Check className="h-4 w-4 shrink-0" aria-hidden /> Done: 5 people have their new signature & steps. The banner runs 5–24 Dec.
      </p>
      <div className="mt-3 flex h-11 items-center justify-between rounded-[12px] border border-white/15 bg-white/[.05] pl-3.5 pr-1.5 text-[13px] text-white/50">
        Ask or type /
        <span className="grid h-8 w-8 place-items-center rounded-[8px] bg-white text-[#121414]">
          <ArrowUp className="h-4 w-4" aria-hidden />
        </span>
      </div>
    </div>
  );
}

export const SPARKLE = <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#c4a6f2]" aria-hidden />;

/* ── Teams ───────────────────────────────────────────────────────────────── */

const TEAMS = [
  { name: 'Marketing', installed: 6, people: 6, template: 'brandedcard', colour: '#8855cf', who: { name: 'Michael Kent', title: 'Marketing Lead' } },
  { name: 'Kitchen', installed: 2, people: 4, template: 'imagecard', colour: '#0f4c5c', who: { name: 'Sam Rivera', title: 'Head Chef' } },
  { name: 'Front of house', installed: 4, people: 5, template: 'modern', colour: '#c2410c', who: { name: 'Ava Chen', title: 'Front of House Manager' } },
] as const;

const FACES = ['#c9a27e', '#8b7bc6', '#7d9cb3', '#a58bd6', '#6f86a8', '#8a9bb5'];

/** Pick a department, see its design and who has it. */
export function TeamsPicture() {
  const [at, setAt] = useState(0);
  const team = TEAMS[at]!;
  const waiting = team.people - team.installed;
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,245px)_minmax(0,1fr)] lg:gap-6">
      <div className="grid grid-cols-1 content-start gap-3 sm:grid-cols-3 lg:grid-cols-1" role="group" aria-label="Departments">
        {TEAMS.map((t, i) => (
          <button
            key={t.name}
            type="button"
            aria-pressed={i === at}
            onClick={() => setAt(i)}
            className={cn(
              'rounded-[14px] border p-4 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#c4a6f2]',
              i === at ? 'border-[#7d5bc0] bg-[#1d1630]' : 'border-white/10 bg-[#151515] hover:border-white/25',
            )}
          >
            <span className="block text-[15px] font-semibold">{t.name}</span>
            <span className="mt-1 block text-[13px] text-white/60">
              {t.installed} of {t.people} installed
            </span>
            <span className="mt-3 block h-1 overflow-hidden rounded-full bg-white/10">
              <span className="block h-full rounded-full bg-[#8855cf]" style={{ width: `${(t.installed / t.people) * 100}%` }} />
            </span>
          </button>
        ))}
      </div>
      <div className="rounded-[18px] bg-[#16141c] p-3 sm:p-5">
        <MailWindow title={`${team.name} design`}>
          <div className="flex min-h-[200px] items-center sm:min-h-[290px]">
            <Shrink>
              <Drawn data={harbour(team.template, team.colour, team.who)} />
            </Shrink>
          </div>
        </MailWindow>
        <div className="mt-4 flex w-fit max-w-full flex-wrap items-center gap-3 rounded-full border border-white/10 bg-white/[.04] py-1.5 pl-1.5 pr-4 text-[13px] text-white/80">
          <span className="flex">
            {FACES.slice(0, team.people).map((colour, i) => (
              <span key={colour} className={cn('h-7 w-7 rounded-full border-2 border-[#16141c]', i > 0 && '-ml-2')} style={{ background: colour }} />
            ))}
          </span>
          {waiting ? (
            `${waiting} still to install · steps sent`
          ) : (
            <span className="flex items-center gap-1.5">
              <Check className="h-4 w-4" aria-hidden /> Everyone installed
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

/* ── Campaigns ───────────────────────────────────────────────────────────── */

const MONTHS = ['Oct', 'Nov', 'Dec', 'Jan', 'Feb'];
const BARS = [
  { name: 'Spring menu', from: 2, to: 43, background: 'linear-gradient(90deg,#2e1a55,#7c5cf0)' },
  { name: 'Christmas bookings', from: 36, to: 66, background: 'linear-gradient(90deg,#5a3bd0,#b9a2f7)' },
  { name: 'Gift cards', from: 64, to: 98, background: 'linear-gradient(90deg,#121414,#5b6570)' },
];

/** Which banner shows when, across the whole company. */
export function BannerSchedule() {
  return (
    <div className="rounded-[18px] border border-[#e6e3ee] bg-white p-4 md:p-5" role="img" aria-label="Spring menu runs October to November, Christmas bookings in December, gift cards from late December to February">
      <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#6c7272]">Banner schedule · whole company</p>
      <div className="relative mt-3 space-y-2.5">
        {BARS.map((b) => (
          <div key={b.name} className="relative h-9 rounded-[8px] bg-[#f3f2f5]">
            <span
              className="absolute inset-y-1 flex items-center truncate rounded-[6px] px-2.5 text-[12px] font-semibold text-white"
              style={{ left: `${b.from}%`, width: `${b.to - b.from}%`, background: b.background }}
            >
              {b.name}
            </span>
          </div>
        ))}
        <span className="absolute -bottom-1 -top-1 left-[10%] w-px bg-[#121414]" aria-hidden />
      </div>
      <div className="mt-2.5 flex justify-between text-[11.5px] text-[#6c7272]">
        {MONTHS.map((m) => (
          <span key={m}>{m}</span>
        ))}
      </div>
    </div>
  );
}

/* ── Analytics ───────────────────────────────────────────────────────────── */

type Range = 7 | 30 | 90;

const NUMBERS: Record<Range, { clicks: string; up: string; visitors: string; visitorsUp: string; ctr: string; ctrUp: string; scale: number }> = {
  7: { clicks: '468', up: '9%', visitors: '301', visitorsUp: '6%', ctr: '3.1%', ctrUp: '0.2 pts', scale: 0.25 },
  30: { clicks: '1,906', up: '18%', visitors: '1,212', visitorsUp: '11%', ctr: '3.4%', ctrUp: '0.6 pts', scale: 1 },
  90: { clicks: '5,284', up: '24%', visitors: '3,390', visitorsUp: '15%', ctr: '3.2%', ctrUp: '0.4 pts', scale: 2.8 },
};
const LINKS: [string, number][] = [
  ['Google reviews', 724],
  ['Spring banner', 457],
  ['Website', 324],
  ['Instagram', 229],
  ['Book a table', 172],
];

/** Clicks a day: rising, with the dips of a real week. */
const series = (days: Range) => Array.from({ length: days }, (_, i) => 30 + (i / days) * 50 + 7 * Math.sin(i * 1.7) + 4 * Math.sin(i * 0.6));

function Line({ days }: { days: Range }) {
  const values = series(days);
  const top = Math.max(...values);
  const points = values.map((v, i) => `${(i / (values.length - 1)) * 640},${150 - (v / top) * 140}`);
  return (
    <svg viewBox="0 0 640 150" preserveAspectRatio="none" className="mt-4 h-[170px] w-full" aria-hidden>
      {[50, 95].map((y) => (
        <line key={y} x1="0" x2="640" y1={y} y2={y} stroke="#eeecf2" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      ))}
      <polygon points={`0,150 ${points.join(' ')} 640,150`} fill="#ece6fb" />
      <polyline points={points.join(' ')} fill="none" stroke="#7443c4" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

const TILE = 'rounded-[16px] border border-[#e6e3ee] bg-white p-4 md:p-5';
const LABEL = 'text-[11px] font-medium uppercase tracking-[0.1em] text-[#6c7272]';
const Up = ({ children }: { children: ReactNode }) => (
  <p className="mt-1 flex items-center gap-1 text-[12.5px] font-medium text-[#067647]">
    <span aria-hidden>▲</span> {children}
  </p>
);

/** An example of the analytics screen. */
export function NumbersPicture() {
  const [days, setDays] = useState<Range>(30);
  const n = NUMBERS[days];
  return (
    <div>
      <div role="group" aria-label="Period" className="flex w-fit rounded-[10px] border border-[#e2dfe8] bg-[#ecebef] p-1">
        {([7, 30, 90] as const).map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={d === days}
            onClick={() => setDays(d)}
            className={cn(
              'h-9 rounded-[7px] px-3.5 text-[13px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-[#7443c4]',
              d === days ? 'bg-white text-[#121414] shadow-[0_1px_2px_rgba(0,0,0,.12)]' : 'text-[#5e6262]',
            )}
          >
            {d} days
          </button>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ['Clicks', n.clicks, n.up],
          ['Visitors', n.visitors, n.visitorsUp],
          ['Banner CTR', n.ctr, n.ctrUp],
        ].map(([label, value, up]) => (
          <div key={label} className={TILE}>
            <p className={LABEL}>{label}</p>
            <p className="mt-1 text-[28px] font-semibold leading-9 tracking-[-0.02em] md:text-[32px]">{value}</p>
            <Up>{up}</Up>
          </div>
        ))}
        <div className={TILE}>
          <p className={LABEL}>Installed</p>
          <p className="mt-1 text-[28px] font-semibold leading-9 tracking-[-0.02em] md:text-[32px]">12/15</p>
          <p className="mt-1 text-[12.5px] text-[#6c7272]">3 to nudge</p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,290px)]">
        <div className={TILE} role="img" aria-label={`Clicks per day over ${days} days, rising`}>
          <p className={LABEL}>Clicks per day</p>
          <Line days={days} />
        </div>
        <div className={TILE}>
          <p className={LABEL}>Top links</p>
          <ul className="mt-3 space-y-3">
            {LINKS.map(([name, clicks]) => (
              <li key={name}>
                <p className="flex justify-between text-[13.5px]">
                  {name} <b className="font-semibold">{Math.round(clicks * n.scale).toLocaleString('en-AU')}</b>
                </p>
                <span className="mt-1.5 block h-1.5 rounded-full bg-[#ece6fb]">
                  <span className="block h-full rounded-full bg-[#7443c4]" style={{ width: `${(clicks / LINKS[0]![1]) * 100}%` }} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
