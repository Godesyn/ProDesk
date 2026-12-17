/** The parts of Addey's public page that move: how it works, a campaign's year, the numbers. */
import { useEffect, useRef, useState } from 'react';
import { ArrowDown, Pause, Play } from '@shared/components/icons';
import { cn } from '@shared/lib/utils';
import { Fit, prefersStill, useInView } from '@shared/components/prodesk/site/parts';
import { shortDisplay } from '../app/format';
import { DemoQr, Lines, MONO, Phone } from './pictures';
import { Segment } from './playground';

/* ── Create. Print. Change. ──────────────────────────────────────────────── */

const STEPS = [
  { title: 'Paste a link', body: 'Any web page, menu, PDF or profile.' },
  { title: 'Style & print', body: 'Colours, dots and corners. PNG or SVG.' },
  { title: 'Change any time', body: 'Swap the destination. Same code.' },
];
const STEP_SECONDS = 5;

export function Steps() {
  const box = useRef<HTMLDivElement>(null);
  const inView = useInView(box);
  const [step, setStep] = useState(0);
  /** Until someone picks a step themselves. */
  const [auto, setAuto] = useState(() => !prefersStill());

  useEffect(() => {
    if (!auto || !inView) return;
    const next = setTimeout(() => setStep((s) => (s + 1) % STEPS.length), STEP_SECONDS * 1000);
    return () => clearTimeout(next);
  }, [auto, inView, step]);

  return (
    <div ref={box} className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,459fr)_minmax(0,650fr)] md:gap-6">
      <div className="flex flex-col gap-3">
        {STEPS.map((s, i) => (
          <button
            key={s.title}
            type="button"
            aria-pressed={i === step}
            onClick={() => {
              setStep(i);
              setAuto(false);
            }}
            className={cn(
              'relative flex min-h-[92px] flex-1 items-center gap-5 overflow-hidden rounded-[16px] border bg-white px-6 text-left transition-[border-color,box-shadow]',
              i === step ? 'border-[#7fd2f5] shadow-[0_12px_28px_-12px_rgba(14,124,168,.35)]' : 'border-[#e2e4e5] hover:border-[#b9dfef]',
            )}
          >
            <span className={cn('text-[34px] font-semibold leading-none', i === step ? 'text-[var(--app)]' : 'text-[#cdd1d1]')}>{i + 1}</span>
            <span>
              <span className="block text-[18px] font-semibold tracking-[-0.01em] md:text-[19px]">{s.title}</span>
              <span className="mt-1 block text-[14.5px] text-[#5e6262] md:text-[15px]">{s.body}</span>
            </span>
            {auto && inView && i === step && (
              <span
                aria-hidden
                className="absolute inset-x-0 bottom-0 h-[3px] origin-left bg-[var(--app)]"
                style={{ animation: `pd-fill ${STEP_SECONDS}s linear both` }}
              />
            )}
          </button>
        ))}
      </div>
      <div className="grid min-h-[348px] place-items-center overflow-hidden rounded-[22px] border border-[#e2e4e5] bg-white px-5 py-8 shadow-[0_24px_48px_-24px_rgba(20,60,80,.3)]">
        <div key={step} className="flex w-full flex-col items-center duration-500 animate-in fade-in slide-in-from-bottom-2">
          {step === 1 ? <StylePicture /> : <LinkPicture changed={step === 2} />}
        </div>
      </div>
    </div>
  );
}

const Address = ({ path, old }: { path: string; old?: boolean }) => (
  <p className={cn('w-full max-w-[420px] rounded-[10px] [overflow-wrap:anywhere] border border-[#e2e4e5] bg-[#f5f6f6] px-4 py-3 text-[14px]', old && 'text-[#8a8f8f] line-through')} style={MONO}>
    <span className="text-[#9a9f9f]">https://</span> harbourcafe.com.au
    <wbr />
    {path}
  </p>
);

function LinkPicture({ changed }: { changed: boolean }) {
  return (
    <>
      <Address path={changed ? '/menu/autumn' : '/menu/winter'} old={changed} />
      {changed && (
        <div className="mt-2 flex w-full justify-center delay-700 duration-500 fill-mode-both animate-in fade-in slide-in-from-top-2">
          <Address path="/menu/winter" />
        </div>
      )}
      <ArrowDown className="my-4 h-5 w-5 text-[#0e7ca8]" aria-hidden />
      <div className="flex flex-col items-center gap-5 sm:flex-row">
        <span className="rounded-[14px] bg-white p-2 shadow-[0_8px_24px_-8px_rgba(10,30,40,.25)]">
          <DemoQr size={changed ? 96 : 116} />
        </span>
        <div className="text-center sm:text-left">
          <p className="text-[15.5px] text-[#0e7ca8]" style={MONO}>
            {shortDisplay('harbour-menu')}
          </p>
          {changed ? <p className="mt-2 text-[14px] font-semibold text-[#1c7c47]">✓ Same printed code</p> : <FileTypes className="mt-3" />}
        </div>
      </div>
    </>
  );
}

function StylePicture() {
  return (
    <>
      <div className="flex flex-wrap justify-center gap-4 sm:gap-6">
        {STYLED.map((config, i) => (
          <span key={i} className="rounded-[14px] bg-white p-2.5 shadow-[0_8px_24px_-8px_rgba(10,30,40,.25)]">
            <DemoQr config={config} size={104} />
          </span>
        ))}
      </div>
      <FileTypes className="mt-8" />
    </>
  );
}

/** The same code three ways. */
export const STYLED = [
  { dotStyle: 'square', cornerStyle: 'rounded' },
  { dotStyle: 'dots', cornerStyle: 'rounded', foregroundColor: '#136f95' },
  { dotStyle: 'rounded', cornerStyle: 'dot', foregroundColor: '#5e4ab8' },
] as const;

const FileTypes = ({ className }: { className?: string }) => (
  <p className={cn('flex justify-center gap-2 sm:justify-start', className)}>
    {['PNG', 'SVG'].map((t) => (
      <span key={t} className="rounded-full border border-[#e2e4e5] px-3.5 py-1.5 text-[13px] font-medium">
        {t}
      </span>
    ))}
  </p>
);

/* ── One code. Every campaign. ───────────────────────────────────────────── */

/** Days from 1 November to 1 March, and which page the code shows on each. */
const DAYS = 120;
const YEAR = [
  { from: 0, to: 50, name: 'Summer sale', path: '/summer', button: 'Shop the sale', tint: '#d3ecfa', bar: 'bg-[#2fbdf5] text-[#062a3a]' },
  { from: 50, to: 91, name: 'New season', path: '/new-season', button: 'See what’s new', tint: '#c3dde8', bar: 'bg-[#11506b] text-white' },
  { from: 91, to: DAYS, name: 'Menu', path: '/menu', button: 'See the menu', tint: '#e5e9ea', bar: '' },
];
const DAY_MS = 130;

export function CampaignYear() {
  const box = useRef<HTMLDivElement>(null);
  const inView = useInView(box);
  const [playing, setPlaying] = useState(() => !prefersStill());
  const [day, setDay] = useState(0);

  useEffect(() => {
    if (!playing || !inView) return;
    const tick = setInterval(() => setDay((d) => (d + 1) % (DAYS + 1)), DAY_MS);
    return () => clearInterval(tick);
  }, [playing, inView]);

  const now = YEAR.find((w) => day < w.to) ?? YEAR[2]!;
  const today = new Date(2026, 10, 1 + day).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });
  const pct = (d: number) => `${(d / DAYS) * 100}%`;

  return (
    <div ref={box} className="w-full max-w-[651px]">
      <Fit width={651} height={438}>
        <div className="flex h-full flex-col rounded-[26px] border border-white/15 bg-white/[.06] p-7 text-white">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[16px] font-semibold">Seasonal window poster</p>
              <p className="mt-1 text-[14px] text-[#5fc9f2]" style={MONO}>
                {shortDisplay('hc-season')}
              </p>
              <p className="mt-1.5 flex items-center gap-2 text-[12.5px] text-white/80">
                <span className="h-[7px] w-[7px] rounded-full bg-[#2fbdf5]" /> Same printed code all year
              </p>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-white/65">Today</p>
              <p className="mt-1 text-[26px] font-semibold tabular-nums tracking-[-0.02em]">{today}</p>
            </div>
          </div>
          <div className="mt-6 flex flex-1 items-center gap-6">
            <Phone className="h-[290px] w-[148px] shrink-0 rounded-[26px] border-[7px] text-[#121414] shadow-none">
              <div key={now.name} className="flex h-full flex-col p-3 duration-500 animate-in fade-in slide-in-from-right-3">
                <p className="w-fit rounded-full bg-[#f1f3f3] px-2 py-1 text-[10px] text-[#4b4f4f]" style={MONO}>
                  {now.path}
                </p>
                <p className="mt-2 text-[16px] font-semibold tracking-[-0.02em]">{now.name}</p>
                <span className="mb-2.5 mt-2 block h-[88px] rounded-[9px]" style={{ background: now.tint }} />
                <Lines widths={[90, 62]} />
                <span className="mt-auto grid h-8 place-items-center rounded-full bg-[#2fbdf5] text-[11.5px] font-semibold text-[#062a3a]">{now.button}</span>
              </div>
            </Phone>
            <div className="relative min-w-0 flex-1">
              <div className="mb-3.5 flex justify-between text-[12px] text-white/75">
                {['Nov', 'Dec', 'Jan', 'Feb', 'Mar'].map((m) => (
                  <span key={m}>{m}</span>
                ))}
              </div>
              <div className="relative h-[44px] rounded-[9px] bg-white/10">
                {YEAR.slice(0, 2).map((w) => (
                  <span
                    key={w.name}
                    className={cn('absolute inset-y-1 flex items-center rounded-[7px] px-3 text-[13px] font-semibold', w.bar)}
                    style={{ left: pct(w.from), width: pct(w.to - w.from) }}
                  >
                    {w.name}
                  </span>
                ))}
              </div>
              <p className="mt-3.5 flex h-[36px] items-center rounded-[9px] bg-white/15 px-3 text-[13px] text-white/85">Fallback · /menu</p>
              <span aria-hidden className="absolute top-[22px] h-[102px] w-[2px] -translate-x-1/2 bg-white" style={{ left: pct(day) }}>
                <span className="absolute -top-1 left-1/2 h-3 w-3 -translate-x-1/2 rounded-full bg-white" />
              </span>
              <div className="mt-4 flex items-center justify-between">
                <p className="text-[13.5px] text-white/75">
                  Now showing: <b className="ml-1 font-semibold text-white">{now.name}</b>
                </p>
                <button
                  type="button"
                  onClick={() => setPlaying(!playing)}
                  aria-label={playing ? 'Pause' : 'Play'}
                  className="relative grid h-8 w-8 place-items-center rounded-full border border-white/50 outline-none before:absolute before:-inset-5 hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white"
                >
                  {playing ? <Pause className="h-3.5 w-3.5" fill="currentColor" strokeWidth={0} /> : <Play className="ml-0.5 h-3.5 w-3.5" fill="currentColor" strokeWidth={0} />}
                </button>
              </div>
            </div>
          </div>
        </div>
      </Fit>
    </div>
  );
}

/* ── See every scan ──────────────────────────────────────────────────────── */

const RANGES = {
  '7d': { clicks: 1284, scans: 1002, countries: 7, line: [38, 44, 41, 57, 52, 68, 74], phones: [61, 32, 7] },
  '30d': { clicks: 5646, scans: 4410, countries: 12, line: [22, 34, 33, 46, 45, 60, 55, 78, 82, 76, 97], phones: [58, 34, 8] },
  '90d': { clicks: 15210, scans: 11873, countries: 19, line: [16, 20, 31, 28, 40, 52, 47, 59, 71, 66, 84, 92], phones: [55, 35, 10] },
};
/** What the same days look like with robots counted: more clicks, the same scans. */
const BOTS = 1.18;

/** A smooth line through the points, in a 100 × 100 box. */
function curve(points: number[]): string {
  const at = points.map((y, x) => [(x / (points.length - 1)) * 100, 100 - y * 0.84] as const);
  return at.reduce((path, [x, y], i) => {
    if (!i) return `M${x} ${y}`;
    const [px, py] = at[i - 1]!;
    const mid = (px + x) / 2;
    return `${path}C${mid} ${py} ${mid} ${y} ${x} ${y}`;
  }, '');
}

export function NumbersCard() {
  const [range, setRange] = useState<keyof typeof RANGES>('30d');
  const [bots, setBots] = useState(false);
  const { clicks, scans, countries, line, phones } = RANGES[range];
  const clickLine = curve(line.map((y) => y * (bots ? 1.12 : 1)));
  const stats = [
    { name: 'Clicks', value: Math.round(clicks * (bots ? BOTS : 1)) },
    { name: 'QR scans', value: scans },
    { name: 'Countries', value: countries },
  ];
  return (
    <div className="rounded-[24px] border border-[#e2e4e5] bg-white p-5 shadow-[0_24px_60px_-28px_rgba(20,40,50,.3)] md:p-7">
      <div className="flex flex-wrap justify-between gap-2.5">
        <div className="rounded-[9px] bg-[#eceeee] p-[3px]" role="group" aria-label="Days">
          {(Object.keys(RANGES) as (keyof typeof RANGES)[]).map((r) => (
            <Segment key={r} on={r === range} onClick={() => setRange(r)}>
              {r}
            </Segment>
          ))}
        </div>
        <div className="rounded-[9px] bg-[#eceeee] p-[3px]" role="group" aria-label="Who to count">
          <Segment on={!bots} onClick={() => setBots(false)}>
            Humans
          </Segment>
          <Segment on={bots} onClick={() => setBots(true)}>
            + Bots
          </Segment>
        </div>
      </div>
      <dl className="mt-6 flex gap-8 md:gap-10">
        {stats.map((s) => (
          <div key={s.name}>
            <dt className="text-[13.5px] text-[#5e6262]">{s.name}</dt>
            <dd className="mt-0.5 text-[27px] font-semibold tabular-nums tracking-[-0.03em] md:text-[32px]">{s.value.toLocaleString('en-AU')}</dd>
          </div>
        ))}
      </dl>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="mt-5 h-[150px] w-full overflow-visible md:h-[176px]" aria-hidden>
        <defs>
          <linearGradient id="numbers-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#2fbdf5" stopOpacity=".3" />
            <stop offset="1" stopColor="#2fbdf5" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[25, 50, 75].map((y) => (
          <path key={y} d={`M0 ${y}H100`} stroke="#eceeee" vectorEffect="non-scaling-stroke" />
        ))}
        <path d={`${clickLine}V100H0Z`} fill="url(#numbers-fill)" />
        <path d={clickLine} fill="none" stroke="#2fbdf5" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
        <path d={curve(line.map((y) => y * 0.72 - 4))} fill="none" stroke="#11323f" strokeWidth="2" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="mt-4 flex items-center gap-5 text-[12.5px] text-[#5e6262]">
        <span className="flex items-center gap-1.5">
          <span className="h-[3px] w-3.5 rounded-full bg-[#2fbdf5]" /> Clicks
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3.5 border-t-2 border-dashed border-[#11323f]" /> QR scans
        </span>
        <span className="ml-auto">Example numbers</span>
      </div>
      <ul className="mt-5 space-y-3 text-[14.5px]">
        {['iPhone', 'Android', 'Desktop'].map((name, i) => (
          <li key={name} className="flex items-center gap-4">
            <span className="w-[68px]">{name}</span>
            <span className="h-2 flex-1 overflow-hidden rounded-full bg-[#eceeee]">
              <span className="block h-full rounded-full bg-[#121414] transition-[width] duration-500" style={{ width: `${phones[i]}%` }} />
            </span>
            <span className="w-9 text-right font-semibold tabular-nums">{phones[i]}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
