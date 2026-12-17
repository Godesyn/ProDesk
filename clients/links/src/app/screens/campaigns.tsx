import { useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'wouter';
import { useInfiniteQuery } from '@tanstack/react-query';
import { CalendarClock, CalendarRange, CopyPlus, Ellipsis, ExternalLink, Eye, Plus, SearchX, Trash2 } from '@shared/components/icons';
import { useDebounced } from '@shared/hooks/use-debounced';
import { useTRPC } from '@shared/lib/trpc';
import { cn, formatNumber } from '@shared/lib/utils';
import { Btn, CARD, IconBtn, Modal, Switch, buttonClass } from '@shared/components/prodesk/ui';
import { CodeQr } from '@shared/components/prodesk/code-qr';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@shared/components/ui/dropdown-menu';
import { useAddey } from '../addey';
import { dayMonth, shortDisplay, shortUrl, type Campaign } from '../format';
import { useDeleteCode } from '../parts/delete-code';
import { codeName, codePath, useGoLive } from '../parts/go-live';
import { FloatingNew, PageHead, Pick, SearchBox } from '@shared/components/prodesk/page';
import { dated, scheduleOf } from '../parts/schedule';
import { barsOf, fallbackLabel } from '../parts/schedule-editor';
import { CampaignChip, nextWindow } from '../parts/schedule-view';
import { Empty, Grey } from '@shared/components/prodesk/states';
import { SmallError } from '../parts/states';
import { Timeline, monthsFrom } from '@shared/components/prodesk/timeline';

type Show = 'all' | 'live' | 'off';

export function CampaignsPage() {
  const { canEdit, overview, price, free } = useAddey();
  const any = overview.counts.campaigns > 0;
  return (
    <>
      <PageHead
        title="Campaigns"
        sub={`One QR code that switches pages on a schedule.${!free && price.campaign ? ` ${price.campaign} a month while it’s live.` : ''}`}
      >
        {canEdit && any && (
          <Link href="/campaigns/new" className={buttonClass('app', 'max-md:hidden')}>
            <Plus className="h-4 w-4" aria-hidden /> New campaign
          </Link>
        )}
      </PageHead>
      {any ? <AllCampaigns /> : <FirstTime />}
      {canEdit && any && <FloatingNew href="/campaigns/new" label="New campaign" />}
    </>
  );
}

function FirstTime() {
  const { canEdit, price, free } = useAddey();
  const [explaining, setExplaining] = useState(false);
  return (
    <>
      <Empty
        icon={<CalendarRange />}
        title="No campaigns yet"
        note={free ? 'Free during the beta.' : price.campaign ? `${price.campaign} a month while it’s live.` : undefined}
        actions={
          <>
            {canEdit && (
              <Link href="/campaigns/new" className={buttonClass('app')}>
                New campaign
              </Link>
            )}
            <Btn look="outline" onClick={() => setExplaining(true)}>
              How campaigns work
            </Btn>
          </>
        }
      >
        One printed code, a schedule of pages: winter menu now, spring sale in March.
      </Empty>
      {explaining && (
        <Modal title="How campaigns work" onClose={() => setExplaining(false)} className="max-w-[440px]">
          <ol className="space-y-4 p-5 text-[13.5px] leading-5">
            {[
              ['Make one code and print it', 'It goes on your menus, windows or flyers once, and never needs a reprint.'],
              ['Add windows', 'Each one is a page and the dates it should show. They can’t overlap: a code points to one page at a time.'],
              ['Pick a fallback', 'In between, people go to a page you choose, or see a short message.'],
              ['Switch it on', 'Pages change by themselves, on time. You can edit what’s coming up whenever you like.'],
            ].map(([title, text], i) => (
              <li key={title} className="flex gap-3">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#e3f4fd] text-[12px] font-semibold text-[#0b5c82]">{i + 1}</span>
                <div>
                  <p className="font-semibold">{title}</p>
                  <p className="text-[#5b6060]">{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </Modal>
      )}
    </>
  );
}

function AllCampaigns() {
  const trpc = useTRPC();
  const { brand, overview } = useAddey();
  const { campaigns: all, liveCampaigns: live } = overview.counts;
  const [params, setParams] = useSearchParams();
  const asked = params.get('show');
  const show: Show = asked === 'live' || asked === 'off' ? asked : 'all';
  const view = (next: Show) => setParams(next === 'all' ? {} : { show: next }, { replace: true });
  const [text, setText] = useState('');
  const search = useDebounced(text.trim(), 300);

  const list = useInfiniteQuery(
    trpc.linkCampaigns.list.infiniteQueryOptions(
      { brandId: brand.id, limit: 24, search: search || undefined, isActive: show === 'all' ? undefined : show === 'live' },
      // A window can open or close while this is on screen.
      { getNextPageParam: (last) => last.nextCursor ?? undefined, placeholderData: (before) => before, refetchInterval: 60_000 },
    ),
  );
  const campaigns = list.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2.5">
        <SearchBox label="Search campaigns" value={text} onChange={setText} />
        <Pick
          label="Show"
          value={show}
          onChange={view}
          options={[
            { id: 'all', name: `All ${all}` },
            { id: 'live', name: `Live ${live}` },
            { id: 'off', name: `Off ${all - live}` },
          ]}
        />
      </div>
      {list.isError ? (
        <SmallError what="your campaigns" onRetry={() => void list.refetch()} />
      ) : list.isPending ? (
        <Grey className="h-[280px]" />
      ) : campaigns.length > 0 ? (
        <>
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {campaigns.map((c) => (
              <CampaignCard key={c.id} campaign={c} />
            ))}
          </ul>
          {list.hasNextPage && (
            <div className="mt-4 text-center">
              <Btn look="outline" disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>
                {list.isFetchingNextPage ? 'Loading…' : 'Show more'}
              </Btn>
            </div>
          )}
          <ScheduleCard campaigns={campaigns} />
        </>
      ) : (
        <Empty
          icon={search ? <SearchX /> : <CalendarRange />}
          title={search ? `No campaigns match “${search}”` : show === 'live' ? 'No live campaigns' : 'No campaigns switched off'}
          actions={
            <Btn
              look="outline"
              onClick={() => {
                setText('');
                view('all');
              }}
            >
              Show all campaigns
            </Btn>
          }
        >
          {search ? 'Check the spelling, or search for the short link instead.' : 'Switch a campaign on or off from its card.'}
        </Empty>
      )}
    </>
  );
}

function CampaignCard({ campaign: c }: { campaign: Campaign }) {
  const { canEdit, timeZone } = useAddey();
  const { switchOn, switchOff, busy } = useGoLive();
  const [, navigate] = useLocation();
  const deleteCode = useDeleteCode();
  const name = codeName(c);
  const next = nextWindow(c.windows);
  return (
    <li className={cn(CARD, 'relative flex flex-col p-4 hover:border-[#c3c8c9]')}>
      <div className="flex gap-3">
        <CodeQr slug={c.slug} config={c.qrConfig} size={56} bare />
        <div className="min-w-0 flex-1">
          <Link
            href={codePath(c)}
            className="block truncate text-[14px] font-semibold leading-5 outline-none after:absolute after:inset-0 after:rounded-[12px] focus-visible:after:ring-2 focus-visible:after:ring-[#121414]"
          >
            {name}
          </Link>
          <p className="truncate text-[12.5px] leading-[18px] text-[#0e7ca8]">{shortDisplay(c.slug)}</p>
          <div className="mt-1.5 flex">
            <CampaignChip campaign={c} />
          </div>
        </div>
        <div className="text-right">
          <p className="text-[20px] font-semibold leading-6 tabular-nums">{formatNumber(c.clickCount)}</p>
          <p className="text-[11.5px] text-[#6c7272]">{c.clickCount === 1 ? 'click' : 'clicks'}</p>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-1 border-t border-[#eceeee] pt-2">
        <p className="min-w-0 flex-1 truncate text-[12.5px] text-[#5b6060]">
          {next ? `Next: ${next.label || 'a new page'} on ${dayMonth(next.startsAt, timeZone)}` : 'Nothing scheduled ahead'}
        </p>
        <div className="relative z-10 flex items-center">
          {canEdit && (
            <Switch
              on={c.isActive}
              disabled={busy === c.id}
              label={`${name} is ${c.isActive ? 'live' : 'off'}`}
              onChange={(on) => (on ? switchOn(c) : void switchOff(c))}
            />
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <IconBtn label={`More for ${name}`}>
                <Ellipsis className="h-4 w-4" />
              </IconBtn>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem onSelect={() => navigate(codePath(c))}>
                <Eye className="h-4 w-4" /> Open
              </DropdownMenuItem>
              {c.isActive && (
                <DropdownMenuItem asChild>
                  <a href={shortUrl(c.slug)} target="_blank" rel="noreferrer">
                    <ExternalLink className="h-4 w-4" /> Test the link
                  </a>
                </DropdownMenuItem>
              )}
              {canEdit && (
                <>
                  <DropdownMenuItem onSelect={() => navigate(`${codePath(c)}/schedule`)}>
                    <CalendarClock className="h-4 w-4" /> Edit schedule
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => navigate(`/campaigns/new?from=${c.id}`)}>
                    <CopyPlus className="h-4 w-4" /> Duplicate
                  </DropdownMenuItem>
                  <DropdownMenuItem destructive onSelect={() => deleteCode(c)}>
                    <Trash2 className="h-4 w-4" /> Delete
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </li>
  );
}

/** All of them along one calendar. */
function ScheduleCard({ campaigns }: { campaigns: Campaign[] }) {
  const { timeZone } = useAddey();
  const [months, setMonths] = useState<'1' | '3'>('3');
  // The marker and the bars move with the clock.
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 60_000);
    return () => clearInterval(t);
  }, []);
  return (
    <section aria-label="Schedule" className={cn(CARD, 'mt-5 p-4 md:p-5')}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-semibold">Schedule</h2>
        <Pick
          label="How much to show"
          value={months}
          onChange={setMonths}
          options={[
            { id: '1', name: 'Month' },
            { id: '3', name: 'Quarter' },
          ]}
        />
      </div>
      <Timeline
        timeZone={timeZone}
        stretch={monthsFrom(timeZone, Number(months))}
        rows={campaigns.map((c) => {
          const { windows, between } = scheduleOf(c, timeZone);
          return { id: c.id, name: codeName(c), href: codePath(c), bars: barsOf(dated(windows, timeZone)), fallback: fallbackLabel(between) };
        })}
      />
    </section>
  );
}
