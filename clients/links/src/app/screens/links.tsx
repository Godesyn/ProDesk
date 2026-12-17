import { useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'wouter';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Copy, CopyPlus, Ellipsis, ExternalLink, Eye, Plus, QrCode, SearchX, ToggleLeft, Trash2 } from '@shared/components/icons';
import { useDebounced } from '@shared/hooks/use-debounced';
import { useTRPC } from '@shared/lib/trpc';
import { cn, formatNumber, formatPrice } from '@shared/lib/utils';
import { Btn, CARD, EYEBROW, IconBtn, Switch, buttonClass } from '@shared/components/prodesk/ui';
import { AddeyArt } from '@shared/components/prodesk/app-art';
import { CodeQr } from '@shared/components/prodesk/code-qr';
import { Spark } from '@shared/components/prodesk/clicks-chart';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@shared/components/ui/dropdown-menu';
import { PARKING_DAYS, type CodeState } from '@server/modules/short-links/code-state';
import { useAddey } from '../addey';
import { bareUrl, change, dayMonth, plural, shortDisplay, shortUrl, type Code } from '../format';
import { copyLink } from '../parts/actions';
import { CodeChip } from '../parts/code-chip';
import { useDeleteCode } from '../parts/delete-code';
import { codeName, codePath, useGoLive } from '../parts/go-live';
import { FloatingNew, LINK, PageHead, Pick, SearchBox, Stat } from '@shared/components/prodesk/page';
import { Empty, Grey } from '@shared/components/prodesk/states';
import { SmallError } from '../parts/states';

type Show = 'all' | CodeState;
const SHOWS: Show[] = ['all', 'live', 'draft', 'parked'];

export function LinksPage() {
  const { canEdit, overview } = useAddey();
  const { links } = overview.counts;
  return (
    <>
      <PageHead title="Links" sub="Short links and QR codes you can change after printing.">
        {canEdit && (
          <Link href="/drafts" className={cn(LINK, 'grid min-h-9 place-items-center px-1 text-[13px] md:hidden')}>
            View drafts
          </Link>
        )}
        {canEdit && links > 0 && (
          <Link href="/new" className={buttonClass('app', 'max-md:hidden')}>
            <Plus className="h-4 w-4" aria-hidden /> New link
          </Link>
        )}
      </PageHead>
      {links === 0 ? <FirstTime canEdit={canEdit} /> : <AllLinks />}
      {canEdit && links > 0 && <FloatingNew href="/new" label="New link" />}
    </>
  );
}

function FirstTime({ canEdit }: { canEdit: boolean }) {
  const { price, free } = useAddey();
  if (!canEdit) {
    return (
      <Empty icon={<QrCode />} title="No links yet">
        When someone on your team makes a short link or a QR code, it shows up here.
      </Empty>
    );
  }
  return (
    <section className="flex flex-col items-center gap-8 rounded-[16px] bg-[#f1f9fd] p-6 md:p-10 lg:flex-row lg:gap-14">
      <AddeyArt />
      <div className="max-w-[460px]">
        <h2 className="text-[24px] font-semibold leading-8 tracking-[-0.02em] md:text-[28px] md:leading-9">
          Print once.
          <br />
          Change it forever.
        </h2>
        <p className="mt-2 text-[14px] leading-[21px] text-[#4b4f4f]">
          Make your first link in seconds. It’s free while you build
          {!free && price.link ? `: you only pay ${price.link} a month once a code is live.` : '.'}
        </p>
        <ol className="mt-5 space-y-2.5 text-[13.5px] leading-5">
          {[
            'Paste the page you want people to land on',
            'Style the QR and download it as PNG or SVG',
            'Change where it goes any time, with no reprint',
          ].map((step, i) => (
            <li key={step} className="flex gap-2.5">
              <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-white text-[11px] font-semibold text-[#0b5c82]">{i + 1}</span>
              {step}
            </li>
          ))}
        </ol>
        <div className="mt-6 flex flex-wrap gap-2">
          <Link href="/new" className={buttonClass('app')}>
            <Plus className="h-4 w-4" aria-hidden /> Create your first link
          </Link>
          <Link href="/bulk" className={buttonClass('outline')}>
            Paste a list
          </Link>
        </div>
      </div>
    </section>
  );
}

function Numbers() {
  const { overview, price, free, seesMoney, entitlement, timeZone } = useAddey();
  const { counts, monthly, top } = overview;
  const week = change(overview.clicks7d, overview.clicksPrevious7d);
  return (
    <div className={cn('mb-5 grid grid-cols-2 gap-3', monthly ? 'lg:grid-cols-4' : 'lg:grid-cols-3')}>
      <Stat
        label="Live codes"
        value={formatNumber(counts.live)}
        note={!seesMoney ? undefined : free ? 'Free during the beta' : price.link ? `${price.link} a month each` : undefined}
      />
      <Stat label="Clicks · last 7 days" value={formatNumber(overview.clicks7d)} note={week ? `${week.text} vs last week` : undefined} up={week?.up} />
      <Stat
        label="Top link"
        value={top ? codeName(top) : '—'}
        note={top ? `${plural(top.clicks, 'click')} in 30 days` : 'No clicks yet'}
        className={cn(!monthly && 'max-lg:col-span-2')}
      />
      {monthly && (
        <Stat
          label={overview.nextInvoiceOn ? 'Next invoice' : 'Each month'}
          value={free ? 'Free' : formatPrice(monthly.amount, entitlement.currency)}
          note={free ? 'During the beta' : overview.nextInvoiceOn ? dayMonth(overview.nextInvoiceOn, timeZone) : 'For what’s live now'}
        />
      )}
    </div>
  );
}

function AllLinks() {
  const trpc = useTRPC();
  const { brand, canEdit, overview } = useAddey();
  const { counts } = overview;
  // In the address, so coming back from a link finds the same list.
  const [params, setParams] = useSearchParams();
  const show = SHOWS.find((s) => s === params.get('show')) ?? 'all';
  const [text, setText] = useState(params.get('q') ?? '');
  const search = useDebounced(text.trim(), 300);

  const put = (key: string, value: string | null) =>
    setParams(
      (old) => {
        const next = new URLSearchParams(old);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );
  const view = (next: Show) => put('show', next === 'all' ? null : next);
  useEffect(() => {
    if ((params.get('q') ?? '') !== search) put('q', search);
    // Only what's typed moves this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const list = useInfiniteQuery(
    trpc.shortLinks.list.infiniteQueryOptions(
      { brandId: brand.id, kind: 'link', limit: 25, search: search || undefined, state: show === 'all' ? undefined : show },
      { getNextPageParam: (last) => last.nextCursor ?? undefined, placeholderData: (before) => before },
    ),
  );
  const codes = list.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <>
      <Numbers />
      <div className="mb-3 flex flex-wrap items-center gap-2.5">
        <SearchBox label="Search links or destinations" value={text} onChange={setText} />
        <Pick
          label="Show"
          value={show}
          onChange={view}
          options={[
            { id: 'all', name: `All ${counts.links}` },
            { id: 'live', name: `Live ${counts.live}` },
            { id: 'draft', name: `Off ${counts.drafts}` },
            { id: 'parked', name: `Parked ${counts.parked}` },
          ]}
        />
        {canEdit && (
          <Link href="/drafts" className={cn(LINK, 'ml-auto text-[13px] max-md:hidden')}>
            View drafts
          </Link>
        )}
      </div>

      {list.isError ? (
        <SmallError what="your links" onRetry={() => void list.refetch()} />
      ) : list.isPending ? (
        <Grey className="h-[280px]" />
      ) : codes.length > 0 ? (
        <>
          <div className={cn(CARD, 'max-md:border-0')}>
            <div className={cn(EYEBROW, COLUMNS, 'rounded-t-[12px] border-b border-[#e2e4e5] bg-[#f5f6f6] px-4 py-2.5 max-md:hidden')} aria-hidden>
              <span>QR</span>
              <span>Link</span>
              <span>Destination</span>
              <span className="max-lg:hidden">7 days</span>
              <span className="text-right">Clicks</span>
              <span>Status</span>
              <span />
            </div>
            <ul className="max-md:space-y-2.5 md:divide-y md:divide-[#eceeee]">
              {codes.map((code) => (
                <LinkRow key={code.id} code={code} />
              ))}
            </ul>
          </div>
          {list.hasNextPage && (
            <div className="mt-4 text-center">
              <Btn look="outline" disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>
                {list.isFetchingNextPage ? 'Loading…' : 'Show more'}
              </Btn>
            </div>
          )}
        </>
      ) : search ? (
        <Empty
          icon={<SearchX />}
          title={`No links match “${search}”`}
          actions={
            <Btn look="outline" onClick={() => setText('')}>
              Clear search
            </Btn>
          }
        >
          Check the spelling, or search for where the link goes instead.
        </Empty>
      ) : (
        <Empty
          icon={<ToggleLeft />}
          title={show === 'live' ? 'Nothing is live yet' : show === 'parked' ? 'No parked links' : 'No links switched off'}
          actions={
            <Btn look="outline" onClick={() => view('all')}>
              Show all links
            </Btn>
          }
        >
          {show === 'live'
            ? 'Switch a link on when you’re ready to print it.'
            : show === 'parked'
              ? `Codes you switch off wait here for ${PARKING_DAYS} days before they’re deleted.`
              : 'Links you’ve made but never switched on show up here.'}
        </Empty>
      )}
    </>
  );
}

const COLUMNS =
  'md:grid md:grid-cols-[40px_minmax(0,1.3fr)_minmax(0,1.2fr)_52px_minmax(90px,auto)_116px] md:items-center md:gap-3 lg:grid-cols-[40px_minmax(0,1.3fr)_minmax(0,1.3fr)_80px_56px_176px_116px]';

function LinkRow({ code }: { code: Code }) {
  const { canEdit } = useAddey();
  const { switchOn, switchOff, busy } = useGoLive();
  const name = codeName(code);
  const power = canEdit && (
    <Switch
      on={code.isActive}
      disabled={busy === code.id}
      label={`${name} is ${code.isActive ? 'live' : 'off'}`}
      onChange={(on) => (on ? switchOn(code) : void switchOff(code))}
    />
  );
  return (
    <li className={cn(COLUMNS, 'relative px-4 py-3 max-md:rounded-[12px] max-md:border max-md:border-[#e2e4e5] md:hover:bg-[#fafbfb]')}>
      <div className="flex gap-3 md:contents">
        <CodeQr slug={code.slug} config={code.qrConfig} size={40} bare className="max-md:h-14 max-md:w-14" />
        <div className="min-w-0 flex-1">
          {/* The whole row opens the link; the buttons on it sit above this. */}
          <Link
            href={codePath(code)}
            className="block truncate text-[13.5px] font-semibold leading-5 outline-none after:absolute after:inset-0 after:rounded-[12px] focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-[#121414]"
          >
            {name}
          </Link>
          <p className="truncate text-[12.5px] leading-[18px] text-[#0e7ca8]">{shortDisplay(code.slug)}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2 md:hidden">
            <CodeChip code={code} />
            <span className="text-[12px] text-[#6c7272]">{plural(code.clickCount, 'click')}</span>
          </div>
        </div>
        <div className="relative z-10 md:hidden">{power}</div>
      </div>
      <p className="truncate text-[12.5px] text-[#5b6060] max-md:hidden" title={code.destinationUrl ?? undefined}>
        → {bareUrl(code.destinationUrl ?? '')}
      </p>
      <span className="max-lg:hidden">
        <Spark values={code.week} />
      </span>
      <span className="text-right text-[13px] font-medium tabular-nums max-md:hidden">{formatNumber(code.clickCount)}</span>
      <div className="flex min-w-0 max-md:hidden">
        <CodeChip code={code} />
      </div>
      <div className="relative z-10 flex items-center justify-end max-md:hidden">
        <IconBtn label={`Copy ${shortDisplay(code.slug)}`} onClick={() => void copyLink(code.slug)}>
          <Copy className="h-3.5 w-3.5" />
        </IconBtn>
        {power}
        <RowMenu code={code} />
      </div>
    </li>
  );
}

function RowMenu({ code }: { code: Code }) {
  const { canEdit } = useAddey();
  const [, navigate] = useLocation();
  const deleteCode = useDeleteCode();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <IconBtn label={`More for ${codeName(code)}`}>
          <Ellipsis className="h-4 w-4" />
        </IconBtn>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem onSelect={() => navigate(codePath(code))}>
          <Eye className="h-4 w-4" /> Open
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href={code.isActive ? shortUrl(code.slug) : (code.destinationUrl ?? '')} target="_blank" rel="noreferrer">
            <ExternalLink className="h-4 w-4" /> {code.isActive ? 'Test the link' : 'See the page'}
          </a>
        </DropdownMenuItem>
        {canEdit && (
          <>
            <DropdownMenuItem onSelect={() => navigate(`/new?from=${code.id}`)}>
              <CopyPlus className="h-4 w-4" /> Duplicate
            </DropdownMenuItem>
            <DropdownMenuItem destructive onSelect={() => deleteCode(code)}>
              <Trash2 className="h-4 w-4" /> Delete
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
