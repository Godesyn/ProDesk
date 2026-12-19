/** What people click in the team's signatures. */
import { Link, useSearchParams } from 'wouter';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChartNoAxesColumn, Download } from '@shared/components/icons';
import type { RouterOutputs } from '@server/trpc/router';
import { change, plural, share } from '@shared/lib/desk-format';
import { csvFile, saveFile } from '@shared/lib/files';
import { useTRPC } from '@shared/lib/trpc';
import { cn, formatNumber } from '@shared/lib/utils';
import { ClicksChart } from '@shared/components/prodesk/clicks-chart';
import { PageHead, Pick, Stat } from '@shared/components/prodesk/page';
import { Empty, SmallLoading } from '@shared/components/prodesk/states';
import { Bars, MoreBreakdowns, RangePick, deviceName, type Range } from '@shared/components/prodesk/stats';
import { Btn, CARD, Face, buttonClass, initialsOf } from '@shared/components/prodesk/ui';
import { usePeopleActions } from '../parts/people-table';
import { SmallError } from '../parts/states';
import { useSigkitt } from '../sigkitt';

type Data = RouterOutputs['sigkitt']['analytics'];

export function AnalyticsPage() {
  const trpc = useTRPC();
  const { brand } = useSigkitt();
  const [params, setParams] = useSearchParams();
  const asked = params.get('days');
  const range: Range = asked === '7' || asked === '90' ? asked : '30';
  const withBots = params.has('bots');
  const put = (next: { range?: Range; bots?: boolean }) => {
    const { range: days = range, bots = withBots } = next;
    setParams({ ...(days !== '30' && { days }), ...(bots && { bots: '1' }) }, { replace: true });
  };
  const stats = useQuery({
    ...trpc.sigkitt.analytics.queryOptions({ brandId: brand.id, days: Number(range) as 7 | 30 | 90, includeBots: withBots }),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
  const s = stats.data;
  if (!s) return stats.isError ? <SmallError what="the numbers" onRetry={() => void stats.refetch()} /> : <SmallLoading />;

  const nothingYet = !s.clicks && !s.previous.clicks && !s.botCount;
  const up = change(s.clicks, s.previous.clicks);
  const upUnique = change(s.uniqueVisitors, s.previous.unique);
  const left = s.people.total - s.people.installed;
  const onBanners = s.byLink.find((l) => l.label === 'Banner')?.clicks ?? 0;
  return (
    <>
      <PageHead title="Analytics" sub={`Clicks from every signature in ${brand.name}.`}>
        <Pick
          label="Who to count"
          value={withBots ? 'all' : 'people'}
          onChange={(v) => put({ bots: v === 'all' })}
          options={[
            { id: 'people', name: 'Humans' },
            { id: 'all', name: '+ Bots' },
          ]}
        />
        <RangePick value={range} onChange={(next) => put({ range: next })} />
        <Btn look="outline" disabled={!s.clicks} onClick={() => saveFile(exportFile(s))}>
          <Download className="h-3.5 w-3.5" aria-hidden /> Export CSV
        </Btn>
      </PageHead>
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Signature clicks" value={formatNumber(s.clicks)} note={up?.text ?? `Last ${s.days} days`} up={up?.up} />
          <Stat label="Unique visitors" value={formatNumber(s.uniqueVisitors)} note={upUnique?.text} up={upUnique?.up} />
          <Stat label="Banner clicks" value={formatNumber(onBanners)} note={s.clicks ? `${share(onBanners, s.clicks)} of all clicks` : undefined} />
          <Stat label="Installed" value={`${s.people.installed} of ${s.people.total}`} note={left ? `${left} still to install` : s.people.total ? 'Everyone' : 'Nobody added yet'} />
        </div>
        {nothingYet ? (
          <section className={CARD}>
            <NoClicks people={s.people} />
          </section>
        ) : s.clicks === 0 ? (
          <section className={CARD}>
            <Empty
              icon={<ChartNoAxesColumn />}
              title={`Nothing in the last ${s.days} days`}
              actions={
                range !== '90' && (
                  <Btn look="outline" onClick={() => put({ range: '90' })}>
                    Show 90 days
                  </Btn>
                )
              }
            >
              {withBots || !s.botCount ? 'Nobody clicked a signature in this time.' : `Only bots did: ${plural(s.botCount, 'visit')} we left out.`}
            </Empty>
          </section>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
              <section className={cn(CARD, 'p-4 md:p-5')}>
                <h2 className="mb-3 text-[13.5px] font-semibold">Clicks over time</h2>
                <ClicksChart daily={s.series} height={220} />
              </section>
              <section className={cn(CARD, 'p-4 md:p-5')}>
                <Bars title="Clicks by link" rows={s.byLink.slice(0, 7).map((l) => ({ key: l.label, n: l.clicks }))} total={s.clicks} />
              </section>
            </div>
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <Leaderboard people={s.byPerson} />
              <Banners rows={s.byBanner} total={s.clicks} />
              <section className={cn(CARD, 'p-4 md:p-5')}>
                <Bars title="Devices" rows={s.byDevice} total={s.clicks} name={deviceName} colour="#121414" />
              </section>
            </div>
            <MoreBreakdowns stats={{ ...s, windowClicks: s.clicks }} />
          </>
        )}
        {!withBots && s.botCount > 0 && <p className="text-center text-[12.5px] text-[#6c7272]">{plural(s.botCount, 'visit')} from mail scanners and other bots left out.</p>}
      </div>
    </>
  );
}

/** Clicks only start once a signature is in somebody's emails, so that's the thing to do. */
function NoClicks({ people }: { people: Data['people'] }) {
  const trpc = useTRPC();
  const { brand } = useSigkitt();
  const { sendSteps, sending } = usePeopleActions();
  const list = useQuery(trpc.sigkitt.people.list.queryOptions({ brandId: brand.id }));
  const todo = list.data?.filter((p) => p.status === 'not-installed' || p.status === 'invited' || p.status === 'old-design') ?? [];
  return (
    <Empty
      icon={<ChartNoAxesColumn />}
      title={people.total && !people.installed ? 'Nobody has installed yet' : 'No clicks yet'}
      note="Bots are left out."
      actions={
        todo.length ? (
          <Btn look="app" disabled={sending} onClick={() => void sendSteps(todo)}>
            {sending ? 'Sending…' : 'Send install steps'}
          </Btn>
        ) : (
          !people.total && (
            <Link href="/team" className={buttonClass('app')}>
              Add your team
            </Link>
          )
        )
      }
    >
      {people.total && !people.installed
        ? `${plural(people.total, 'person has', 'people have')} a signature but ${people.total === 1 ? 'hasn’t' : 'haven’t'} put it in their email yet.`
        : 'Clicks show up once someone installs their signature and sends an email.'}
    </Empty>
  );
}

const nameOf = (p: Data['byPerson'][number]) => p.name ?? 'People who left';

function Leaderboard({ people }: { people: Data['byPerson'] }) {
  return (
    <section className={cn(CARD, 'p-4 md:p-5')}>
      <h2 className="text-[13.5px] font-semibold">Whose signature gets clicked</h2>
      <ol className="mt-3 space-y-2.5">
        {people.slice(0, 6).map((p, i) => (
          <li key={p.id ?? i} className="flex items-center gap-3 text-[13px]">
            <span className="w-4 text-right text-[12px] tabular-nums text-[#6c7272]">{i + 1}</span>
            <Face initials={initialsOf(nameOf(p))} className="h-7 w-7 bg-[var(--app)] text-[10px]" />
            <span className="min-w-0 flex-1 truncate">{nameOf(p)}</span>
            <span className="font-medium tabular-nums">{formatNumber(p.clicks)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Banners({ rows, total }: { rows: Data['byBanner']; total: number }) {
  return (
    <section className={cn(CARD, 'p-4 md:p-5')}>
      <h2 className="text-[13.5px] font-semibold">Campaigns</h2>
      {rows.length === 0 ? (
        <p className="mt-2 text-[12.5px] leading-[18px] text-[#6c7272]">
          No banner clicks in this time.{' '}
          <Link href="/campaigns" className="font-medium text-[var(--app-text)] hover:underline">
            See your campaigns
          </Link>
        </p>
      ) : (
        <ul className="mt-3 space-y-3">
          {rows.slice(0, 5).map((b) => (
            <li key={`${b.campaignId}-${b.bannerId}`} className="flex items-center gap-3 text-[13px]">
              <span className="h-7 w-[84px] shrink-0 overflow-hidden rounded-[4px] bg-[#f3f4f4]">
                {b.imageUrl && <img src={b.imageUrl} alt="" className="h-full w-full object-contain" />}
              </span>
              <span className="min-w-0 flex-1 truncate">{b.campaign ?? 'A deleted campaign'}</span>
              <span className="font-medium tabular-nums">{formatNumber(b.clicks)}</span>
              <span className="w-9 text-right text-[12px] tabular-nums text-[#6c7272]">{share(b.clicks, total)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Everything on the page as one spreadsheet. */
function exportFile(s: Data): File {
  const split = (title: string, rows: { key: string; n: number }[], name = (key: string) => key) => [
    null,
    [title, 'Clicks', 'Share'],
    ...rows.map((r) => [name(r.key), r.n, share(r.n, s.clicks)]),
  ];
  return csvFile(`sigkitt-analytics-${s.days}-days.csv`, [
    ['Day', 'Clicks', 'Unique visitors'],
    ...s.series.map((d) => [d.day, d.clicks, d.unique]),
    null,
    ['Link', 'Clicks', 'Share'],
    ...s.byLink.map((l) => [l.label, l.clicks, share(l.clicks, s.clicks)]),
    null,
    ['Person', 'Clicks', 'Share'],
    ...s.byPerson.map((p) => [nameOf(p), p.clicks, share(p.clicks, s.clicks)]),
    null,
    ['Campaign', 'Clicks', 'Share', 'Banner'],
    ...s.byBanner.map((b) => [b.campaign ?? 'A deleted campaign', b.clicks, share(b.clicks, s.clicks), b.imageUrl ?? '']),
    ...split('Device', s.byDevice, deviceName),
    ...split('Browser', s.byBrowser),
    ...split('System', s.byOs),
    ...split('Came from', s.byReferrer),
  ]);
}
