import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowDownRight, ArrowRight, ArrowUpRight, BarChart3, ChevronRight, Plus } from '@shared/components/icons';
import { useTRPC } from '@shared/lib/trpc';
import { cn, formatNumber, formatPrice } from '@shared/lib/utils';
import { AppTile, PRODESK_APPS } from '@shared/components/prodesk/app-tile';
import { CodeQr, type QrConfig } from '@shared/components/prodesk/code-qr';
import { redirectorHost } from '@shared/lib/origins';
import { useAppPrices } from '@shared/auth/desk/layout';
import type { DeskApp } from '@server/modules/desk/apps';
import type { SetupStepId } from '@server/modules/desk/setup';
import type { Brand } from '../suite/data';
import { ABOUT, COMING_SOON } from './apps';
import { AddeyArt } from '@shared/components/prodesk/app-art';
import { ClicksChart } from '@shared/components/prodesk/clicks-chart';
import { Btn, CARD, Chip, EYEBROW, Orb, Tick, buttonClass } from '@shared/components/prodesk/ui';
import { appState, type DeskHome } from './use-desk';

export interface HomeProps {
  brand: Brand;
  home: DeskHome;
  firstName: string | null;
  isMobile: boolean;
  /** Opens the app itself, at a page inside it if given. */
  onOpenApp: (app: DeskApp, path?: string) => void;
  /** The "what is this app" window. */
  onAbout: (app: DeskApp) => void;
  onTeam: () => void;
  onDiscover: () => void;
  onStrategist: () => void;
  onOpenTool: (id: string) => void;
}

export function Home(props: HomeProps) {
  return props.isMobile ? <PhoneHome {...props} /> : <DeskHomePage {...props} />;
}

function DeskHomePage(p: HomeProps) {
  const started = p.home.apps.length > 0;
  return (
    <div className="mx-auto flex w-full max-w-[1180px] flex-col gap-4 p-4 lg:p-6">
      <Banner short={started} />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_272px]">
        <AddeyCard {...p} />
        <div className="grid grid-cols-1 content-start gap-4 md:grid-cols-2 xl:grid-cols-1">
          <SetupCard {...p} />
          <StrategistCard onTry={p.onStrategist} />
        </div>
      </div>
      {p.home.sigkitt && <SigkittCard {...p} />}
      <Workspace {...p} />
      <OtherWork brandId={p.brand.id} onOpenTool={p.onOpenTool} />
    </div>
  );
}

/* ── Banner ─────────────────────────────────────────────────────────────── */

function Banner({ short }: { short: boolean }) {
  return (
    <section
      className={cn(
        'flex items-center justify-between gap-8 overflow-hidden rounded-[14px] px-8',
        short ? 'py-7' : 'py-10',
      )}
      style={{ background: 'linear-gradient(120deg,#e9eaea 0%,#dcdede 45%,#cbcfcf 100%)' }}
    >
      <div>
        <p className="text-[10px] font-medium uppercase tracking-[0.08em] text-[#4b4f4f]">Welcome to ProDesk</p>
        <h1 className="mt-2 text-[26px] font-semibold leading-[30px] tracking-[-0.03em] 2xl:text-[32px] 2xl:leading-9">
          Good work starts with a clear desk.
          <br />
          Your agency, all in one place.
        </h1>
      </div>
      {!short && (
        <p className="hidden w-[230px] shrink-0 rounded-[8px] bg-[#6c7474] p-5 text-[12px] leading-[17px] text-white lg:block">
          ProDesk keeps your clients, projects, people and brand workflows organised so your team can focus on the work
          that matters.
        </p>
      )}
    </section>
  );
}

/* ── App cards ──────────────────────────────────────────────────────────── */

interface Stat {
  value: string;
  label: string;
}

function Stats({ items, className }: { items: Stat[]; className?: string }) {
  return (
    <dl className={cn('flex flex-wrap gap-x-7 gap-y-2', className)}>
      {items.map((s) => (
        <div key={s.label} className="flex flex-col-reverse">
          <dt className="text-[11.5px] text-[#4b4f4f]">{s.label}</dt>
          <dd className="text-[24px] font-semibold leading-7 tracking-[-0.02em]">{s.value}</dd>
        </div>
      ))}
    </dl>
  );
}

const plural = (n: number, one: string, many: string) => `${n === 1 ? one : many}`;

function addeyStats(addey: NonNullable<DeskHome['addey']>): Stat[] {
  return [
    { value: formatNumber(addey.liveCodes), label: plural(addey.liveCodes, 'live code', 'live codes') },
    { value: formatNumber(addey.clicks7d), label: 'clicks · 7 days' },
    ...(addey.monthly
      ? [{ value: formatPrice(addey.monthly.amount, addey.monthly.currency), label: 'a month' }]
      : []),
  ];
}

function sigkittStats(sig: NonNullable<DeskHome['sigkitt']>): Stat[] {
  return [
    { value: formatNumber(sig.people), label: plural(sig.people, 'person', 'people') },
    { value: formatNumber(sig.clicks30d), label: 'clicks · 30 days' },
    ...(sig.monthly ? [{ value: formatPrice(sig.monthly.amount, sig.monthly.currency), label: 'a month' }] : []),
  ];
}

function AppHeading({ app, extra }: { app: DeskApp; extra?: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <AppTile app={app} className="h-10 w-10" />
      <div className="min-w-0">
        <h2 className="text-[16px] font-semibold leading-5">{PRODESK_APPS[app].name}</h2>
        <p className="text-[12px] text-[#4b4f4f]">{PRODESK_APPS[app].kind}</p>
      </div>
      {extra}
    </div>
  );
}

function AddeyCard({ home, onAbout, onOpenApp }: HomeProps) {
  const prices = useAppPrices();
  const addey = home.addey;
  const price = prices?.addeyLiveCode;
  const noAccess = appState(home, 'addey') === 'no-access';
  return (
    <section
      className="flex min-h-[236px] items-center justify-between gap-6 overflow-hidden rounded-[14px] border border-[#cfe6f1] p-6"
      style={{ background: 'linear-gradient(115deg,#eef8fd 0%,#d5eefa 55%,#b7e2f6 100%)' }}
    >
      <div className="flex h-full min-w-0 flex-col">
        <AppHeading app="addey" />
        <p className="mt-5 max-w-[320px] text-[19px] font-semibold leading-6 tracking-[-0.01em]">{PRODESK_APPS.addey.blurb}</p>
        {addey ? (
          <Stats items={addeyStats(addey)} className="mt-5" />
        ) : (
          <p className="mt-2 text-[12.5px] text-[#4b4f4f]">
            Free to build
            {price && `, then ${formatPrice(price.amount, price.currency)} per ${ABOUT.addey.unit} a month`}.
          </p>
        )}
        <div className="mt-auto flex flex-wrap gap-2 pt-6">
          {noAccess ? (
            <p className="text-[12.5px] text-[#4b4f4f]">Ask the brand’s owner for access to Addey.</p>
          ) : (
            <>
              {!addey && (
                <Btn look="outline" onClick={() => onAbout('addey')}>
                  Full details
                </Btn>
              )}
              <Btn onClick={() => onOpenApp('addey')}>
                Open Addey <ArrowRight className="h-3.5 w-3.5" />
              </Btn>
            </>
          )}
        </div>
      </div>
      <AddeyArt className="hidden md:block" />
    </section>
  );
}

function SigkittCard({ home, onOpenApp }: HomeProps) {
  return (
    <section
      className="flex flex-wrap items-center justify-between gap-5 rounded-[14px] border border-[#e0d3f2] px-6 py-5"
      style={{ background: 'linear-gradient(115deg,#f8f4fd 0%,#ebe0f8 100%)' }}
    >
      <AppHeading app="sigkitt" />
      <Stats items={sigkittStats(home.sigkitt!)} />
      <Btn onClick={() => onOpenApp('sigkitt')}>
        Open SigKitt <ArrowRight className="h-3.5 w-3.5" />
      </Btn>
    </section>
  );
}

/* ── Get set up ─────────────────────────────────────────────────────────── */

const STEP_LABEL: Record<SetupStepId, string> = {
  brand: 'Create your brand',
  'first-app': 'Add your first app',
  addey: 'Add Addey',
  sigkitt: 'Add SigKitt',
  'first-code': 'Make your first QR code',
  'go-live': 'Switch a code on',
  people: 'Add your people to SigKitt',
  team: 'Invite your team',
};

function SetupCard({ home, onOpenApp, onAbout, onTeam }: HomeProps) {
  const done = home.setup.filter((s) => s.done).length;
  if (done === home.setup.length) return null;
  const go: Record<SetupStepId, () => void> = {
    brand: () => {},
    'first-app': () => onAbout('addey'),
    addey: () => {},
    sigkitt: () => {},
    'first-code': () => onOpenApp('addey'),
    'go-live': () => onOpenApp('addey'),
    people: () => onOpenApp('sigkitt'),
    team: onTeam,
  };
  return (
    <section className={cn(CARD, 'p-4')}>
      <div className="flex items-baseline justify-between">
        <h2 className="text-[14px] font-semibold">Get set up</h2>
        <span className="text-[11.5px] text-[#6c7272]">
          {done} of {home.setup.length}
        </span>
      </div>
      <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-[#e6e9e9]" aria-hidden>
        <div className="h-full rounded-full bg-[#121414]" style={{ width: `${(done / home.setup.length) * 100}%` }} />
      </div>
      <ul className="mt-2">
        {home.setup.map((s) => (
          <li key={s.id}>
            {s.done ? (
              <span className="flex min-h-9 items-center gap-2.5 text-[12.5px] text-[#6c7272] line-through md:min-h-8">
                <Tick done /> {STEP_LABEL[s.id]}
                <span className="sr-only"> (done)</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={go[s.id]}
                className="group flex min-h-10 w-full items-center gap-2.5 rounded-[6px] text-left text-[12.5px] font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-[#121414] md:min-h-8"
              >
                <Tick done={false} /> {STEP_LABEL[s.id]}
                <ChevronRight className="ml-auto h-3.5 w-3.5 text-[#9aa0a0] group-hover:text-[#121414]" />
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function StrategistCard({ onTry }: { onTry: () => void }) {
  return (
    <section className={cn(CARD, 'p-4')}>
      <div className="flex items-center gap-2.5">
        <Orb className="h-7 w-7" />
        <h2 className="text-[14px] font-semibold">AI Strategist</h2>
      </div>
      <p className="mt-2.5 text-[12px] leading-[17px] text-[#4b4f4f]">
        Get smart, actionable strategies to grow your brand faster.
      </p>
      <Btn onClick={onTry} className="mt-3 w-full">
        Try now <ArrowRight className="h-3.5 w-3.5" />
      </Btn>
    </section>
  );
}

/* ── Your workspace ─────────────────────────────────────────────────────── */

function Workspace({ home, onOpenApp, onAbout }: HomeProps) {
  const addey = home.addey;
  const top = addey?.topCode;
  return (
    <section className={cn(CARD, 'p-5')}>
      <div className="flex items-center justify-between">
        <h2 className="text-[14px] font-semibold">Your workspace</h2>
        <span className={EYEBROW}>{top ? 'Addey' : 'Getting started'}</span>
      </div>
      {addey && top ? (
        <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-[230px_minmax(0,1fr)]">
          <TopCode code={top} onOpen={() => onOpenApp('addey', codePath(top))} />
          <div className="min-w-0">
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <p className="text-[12px] text-[#4b4f4f]">Clicks across all your codes</p>
                <p className="text-[20px] font-semibold leading-7 tracking-[-0.02em]">
                  {formatNumber(addey.clicks30d)}
                  <span className="ml-1.5 text-[12px] font-normal tracking-normal text-[#6c7272]">last 30 days</span>
                </p>
              </div>
              <Change now={addey.clicks30d} before={addey.clicksPrevious30d} />
            </div>
            <ClicksChart daily={addey.daily} />
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center px-4 py-10 text-center">
          <span className="grid h-11 w-11 place-items-center rounded-[10px] bg-[#f0f2f2] text-[#6c7272]">
            <BarChart3 className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <p className="mt-3 text-[14px] font-semibold">Nothing to measure yet</p>
          <p className="mt-1 max-w-[320px] text-[12.5px] leading-[18px] text-[#6c7272]">
            {addey
              ? 'Make your first code and its clicks will show up here.'
              : 'Add Addey, and the clicks on your codes will show up here.'}
          </p>
          <Btn className="mt-4" onClick={() => (addey ? onOpenApp('addey') : onAbout('addey'))}>
            <Plus className="h-3.5 w-3.5" /> {addey ? 'Create a code' : 'Add Addey'}
          </Btn>
        </div>
      )}
    </section>
  );
}

type Top = NonNullable<NonNullable<DeskHome['addey']>['topCode']>;
const codePath = (c: Top) => (c.kind === 'campaign' ? `/campaigns/${c.id}` : `/links/${c.id}`);

function TopCode({ code, onOpen }: { code: Top; onOpen: () => void }) {
  const address = `${redirectorHost() ?? ''}/${code.slug}`;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex flex-col items-start rounded-[10px] border border-[#e2e4e5] bg-[#fafbfb] p-4 text-left outline-none transition-colors hover:border-[#c3c8c9] focus-visible:ring-2 focus-visible:ring-[#121414]"
    >
      <CodeQr slug={code.slug} config={code.qrConfig as QrConfig | null} size={96} bare className="rounded-[4px]" />
      <span className="mt-3 flex w-full items-center gap-2">
        <span className="min-w-0 truncate text-[13px] font-semibold">{code.nickname || code.slug}</span>
        <Chip tone={code.isActive ? 'green' : 'grey'}>{code.isActive ? 'Active' : 'Off'}</Chip>
      </span>
      <span className="mt-0.5 w-full truncate text-[12px] text-[#6c7272]">{address}</span>
      <span className="mt-2 text-[12px]">
        <b className="font-semibold">{formatNumber(code.clicks30d)}</b> {plural(code.clicks30d, 'click', 'clicks')} in 30 days
      </span>
    </button>
  );
}

/** "+6.2%" against the 30 days before; silent when there is nothing to compare with. */
function Change({ now, before }: { now: number; before: number }) {
  if (before === 0) return null;
  const pct = ((now - before) / before) * 100;
  const Arrow = pct < 0 ? ArrowDownRight : ArrowUpRight;
  return (
    <span className="flex items-center gap-0.5 text-[12px] font-medium" title="Compared with the 30 days before">
      <Arrow className={cn('h-3.5 w-3.5', pct < 0 ? 'text-[#b42318]' : 'text-[#117a46]')} aria-hidden />
      {pct >= 0 && '+'}
      {formatNumber(pct, Math.abs(pct) < 10 ? 1 : 0)}%
    </span>
  );
}

/* ── Projects and proposals ─────────────────────────────────────────────── */

/** Work agencies are doing for this brand. Hidden until there is some. */
function OtherWork({ brandId, onOpenTool }: { brandId: string; onOpenTool: (id: string) => void }) {
  const trpc = useTRPC();
  const { data } = useQuery(trpc.brands.dashboardStats.queryOptions({ brandId }));
  const items = data
    ? [
        { value: data.activeProjects, label: plural(data.activeProjects, 'active project', 'active projects') },
        { value: data.pendingActions, label: 'waiting on you' },
        { value: data.connectedAgencies, label: plural(data.connectedAgencies, 'connected agency', 'connected agencies') },
      ].filter((i) => i.value > 0)
    : [];
  if (items.length === 0) return null;
  return (
    <section className={cn(CARD, 'flex flex-wrap items-center justify-between gap-4 p-5')}>
      <h2 className="text-[14px] font-semibold">Projects &amp; agencies</h2>
      <Stats items={items.map((i) => ({ value: formatNumber(i.value), label: i.label }))} />
      <Btn look="outline" onClick={() => onOpenTool('strategy')}>
        Plan what’s next
      </Btn>
    </section>
  );
}

/* ── Phone ──────────────────────────────────────────────────────────────── */

function greeting(now: Date): string {
  const h = now.getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

function PhoneHome(p: HomeProps) {
  const now = new Date();
  const today = now.toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' });
  return (
    <div className="flex flex-col gap-4 px-4 pb-6 pt-2">
      <div>
        <p className={EYEBROW}>{today.replace(',', '')}</p>
        <h1 className="mt-1 text-[26px] font-semibold leading-8 tracking-[-0.02em]">
          {greeting(now)}
          {p.firstName ? `, ${p.firstName}` : ''}.
        </h1>
      </div>
      <PhoneAppCard app="addey" stats={p.home.addey && addeyStats(p.home.addey)} {...p} />
      <PhoneAppCard app="sigkitt" stats={p.home.sigkitt && sigkittStats(p.home.sigkitt)} {...p} />
      <SetupCard {...p} />
      <Workspace {...p} />
      <OtherWork brandId={p.brand.id} onOpenTool={p.onOpenTool} />
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-[14px] font-semibold">More apps</h2>
          <Chip>Coming soon</Chip>
        </div>
        <button
          type="button"
          onClick={p.onDiscover}
          aria-label="See every app"
          className={cn(CARD, 'flex w-full items-center gap-2.5 p-3.5')}
        >
          {COMING_SOON.map((id) => (
            <AppTile key={id} app={id} className="h-9 w-9 opacity-80" />
          ))}
          <ChevronRight className="ml-auto h-4 w-4 text-[#6c7272]" />
        </button>
      </section>
    </div>
  );
}

const PHONE_CARD: Record<DeskApp, string> = {
  addey: 'linear-gradient(115deg,#eef8fd,#c6e8f8)',
  sigkitt: 'linear-gradient(115deg,#f8f4fd,#e2d3f5)',
};

function PhoneAppCard({ app, stats, home, onOpenApp, onAbout }: HomeProps & { app: DeskApp; stats: Stat[] | null }) {
  const state = appState(home, app);
  if (state === 'no-access') return null;
  return (
    <section className="rounded-[14px] p-4" style={{ background: PHONE_CARD[app] }}>
      <AppHeading
        app={app}
        extra={
          <button
            type="button"
            onClick={() => (stats ? onOpenApp(app) : onAbout(app))}
            className={buttonClass('primary', 'ml-auto')}
          >
            {stats ? 'Open' : 'Set up'}
          </button>
        }
      />
      {stats ? (
        <Stats items={stats} className="mt-4" />
      ) : (
        <p className="mt-3 text-[13px] leading-[18px] text-[#4b4f4f]">{PRODESK_APPS[app].blurb} Free to design.</p>
      )}
    </section>
  );
}
