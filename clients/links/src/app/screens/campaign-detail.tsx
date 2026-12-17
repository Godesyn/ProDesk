import { useState, type ReactNode } from 'react';
import { Link, useLocation, useSearchParams } from 'wouter';
import { useQuery } from '@tanstack/react-query';
import { CalendarClock, CalendarRange, Copy, CopyPlus, Ellipsis, ExternalLink, Pencil, Share2, Trash2 } from '@shared/components/icons';
import { useTRPC } from '@shared/lib/trpc';
import { cn, formatNumber } from '@shared/lib/utils';
import { Btn, CARD, Chip, IconBtn, Switch, buttonClass } from '@shared/components/prodesk/ui';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@shared/components/ui/dropdown-menu';
import { activeWindow, resolveCampaignDestination } from '@server/modules/short-links/campaign-schedule';
import { isDown } from '@server/modules/short-links/code-state';
import { fromWallClock, wallClock } from '@server/modules/desk/time-zone';
import { useAddey } from '../addey';
import { bareUrl, dayMonth, dayTime, shortDisplay, shortUrl, type CampaignDetail } from '../format';
import { copyLink, shareQr } from '../parts/actions';
import { CodeNumbers } from '../parts/code-numbers';
import { useDeleteCode } from '../parts/delete-code';
import { EditDetails, EditStyle } from '../parts/edit-code';
import { codeName, useGoLive } from '../parts/go-live';
import { LINK, NOTE_LINK, Note, PageHead, Text } from '@shared/components/prodesk/page';
import { QrPreview } from '../parts/qr-designer';
import { QrReady } from '../parts/qr-ready';
import { scheduleOf } from '../parts/schedule';
import { CampaignChip, ScheduleBars, WindowRows } from '../parts/schedule-view';
import { Empty, SmallLoading } from '@shared/components/prodesk/states';
import { SmallError } from '../parts/states';

/** Loads one campaign for a screen about it. */
export function WithCampaign({ id, children }: { id: string; children: (campaign: CampaignDetail) => ReactNode }) {
  const trpc = useTRPC();
  const campaign = useQuery({
    ...trpc.linkCampaigns.byId.queryOptions({ id }),
    retry: false,
    // The page it shows changes by the clock, with nobody doing anything.
    refetchInterval: 60_000,
  });
  if (campaign.data) return <>{children(campaign.data)}</>;
  if (campaign.isPending) return <SmallLoading />;
  return campaign.error.data?.code !== 'NOT_FOUND' && campaign.error.data?.code !== 'FORBIDDEN' ? (
    <SmallError what="this campaign" onRetry={() => void campaign.refetch()} />
  ) : (
    <Empty
      icon={<CalendarRange />}
      title="We can’t find that campaign"
      actions={
        <Link href="/campaigns" className={buttonClass('outline')}>
          All campaigns
        </Link>
      }
    >
      It may have been deleted, or it belongs to another brand.
    </Empty>
  );
}

export const CampaignDetailPage = ({ id }: { id: string }) => <WithCampaign id={id}>{(campaign) => <Detail campaign={campaign} />}</WithCampaign>;

function Detail({ campaign }: { campaign: CampaignDetail }) {
  const { canEdit, timeZone } = useAddey();
  const { switchOn, switchOff, busy } = useGoLive();
  const deleteCode = useDeleteCode();
  const [, navigate] = useLocation();
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState<'details' | 'style' | null>(canEdit && params.has('style') ? 'style' : null);
  const close = () => {
    setOpen(null);
    if (params.has('style')) setParams({}, { replace: true });
  };
  const name = codeName(campaign);
  const schedule = scheduleOf(campaign, timeZone);
  const edit = `/campaigns/${campaign.id}/schedule`;
  const clicks = new Map(campaign.windows.map((w) => [w.id, w]));

  return (
    <>
      {params.has('made') && <QrReady code={campaign} onDone={() => setParams({}, { replace: true })} />}
      <PageHead
        title={name}
        chip={<CampaignChip campaign={campaign} />}
        sub={
          <>
            <button type="button" className={LINK} onClick={() => void copyLink(campaign.slug)} title="Copy">
              {shortDisplay(campaign.slug)}
            </button>{' '}
            · <Showing campaign={campaign} />
          </>
        }
      >
        {canEdit && (
          <label className="flex items-center gap-1 text-[13px] font-medium">
            {campaign.isActive ? 'Live' : 'Off'}
            <Switch
              on={campaign.isActive}
              disabled={busy === campaign.id}
              label={`${name} is ${campaign.isActive ? 'live' : 'off'}`}
              onChange={(on) => (on ? switchOn(campaign) : void switchOff(campaign))}
            />
          </label>
        )}
        <Btn look="outline" onClick={() => void copyLink(campaign.slug)}>
          <Copy className="h-3.5 w-3.5" aria-hidden /> Copy link
        </Btn>
        {canEdit && (
          <Link href={edit} className={buttonClass('app')}>
            <CalendarClock className="h-3.5 w-3.5" aria-hidden /> Edit schedule
          </Link>
        )}
        {(canEdit || campaign.isActive) && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <IconBtn label="More" className="md:h-9 md:w-9">
                <Ellipsis className="h-4 w-4" />
              </IconBtn>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              {campaign.isActive && (
                <DropdownMenuItem asChild>
                  <a href={shortUrl(campaign.slug)} target="_blank" rel="noreferrer">
                    <ExternalLink className="h-4 w-4" /> Test the link
                  </a>
                </DropdownMenuItem>
              )}
              {canEdit && (
                <>
                  <DropdownMenuItem onSelect={() => setOpen('details')}>
                    <Pencil className="h-4 w-4" /> Edit name and tags
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => navigate(`/campaigns/new?from=${campaign.id}`)}>
                    <CopyPlus className="h-4 w-4" /> Duplicate
                  </DropdownMenuItem>
                  <DropdownMenuItem destructive onSelect={() => deleteCode(campaign, () => navigate('/campaigns', { replace: true }))}>
                    <Trash2 className="h-4 w-4" /> Delete
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </PageHead>

      {isDown(campaign) && (
        <Note
          tone="red"
          className="mb-5"
          title={`The page showing now has been down since ${dayTime(campaign.failingSince!, timeZone)}`}
          action={
            canEdit && (
              <Link href={edit} className={cn(NOTE_LINK, 'inline-flex items-center')}>
                Edit schedule →
              </Link>
            )
          }
        >
          {campaign.current?.type === 'redirect' ? bareUrl(campaign.current.url) : 'It'} isn’t opening
          {campaign.failure ? ` (${campaign.failure})` : ''}. People who scan see a page with your website and phone number until it’s back.
        </Note>
      )}

      <section aria-label="Schedule" className={cn(CARD, 'mb-5 p-4 md:p-5')}>
        <h2 className="mb-3 text-[15px] font-semibold">Schedule</h2>
        <ScheduleBars schedule={schedule} />
      </section>

      <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-[280px_minmax(0,1fr)] lg:grid-cols-[320px_minmax(0,1fr)]">
        <div className="space-y-5">
          <section aria-label="QR code" className={cn(CARD, 'p-4')}>
            <QrPreview slug={campaign.slug} config={campaign.qrConfig ?? {}} />
            <div className="mt-2 flex gap-2 [&>*]:flex-1">
              {canEdit && (
                <Btn look="ghost" onClick={() => setOpen('style')}>
                  Edit style
                </Btn>
              )}
              <Btn look="ghost" className="md:hidden" onClick={() => void shareQr(campaign.slug, campaign.qrConfig)}>
                <Share2 className="h-4 w-4" aria-hidden /> Share
              </Btn>
            </div>
          </section>
          <PreviewDate campaign={campaign} />
          {campaign.tags.length > 0 && (
            <p className="flex flex-wrap gap-1.5">
              {campaign.tags.map((t) => (
                <Chip key={t}>{t}</Chip>
              ))}
            </p>
          )}
        </div>
        <CodeNumbers code={campaign}>
          <section aria-label="By window" className={cn(CARD, 'p-4 md:p-5')}>
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-[13.5px] font-semibold">By window</h2>
              <p className="text-[12px] text-[#6c7272]">Clicks since it started</p>
            </div>
            <WindowRows
              schedule={schedule}
              end={(id) => {
                const w = clicks.get(id!);
                return w && w.startsAt <= new Date() ? formatNumber(w.clicks) : <span title="Not started yet">—</span>;
              }}
            />
          </section>
        </CodeNumbers>
      </div>

      {open === 'details' && <EditDetails code={campaign} onClose={close} />}
      {open === 'style' && <EditStyle code={campaign} onClose={close} />}
    </>
  );
}

/** "Now showing Summer sale until 31 Dec, 9:00". */
export function Showing({ campaign }: { campaign: CampaignDetail }) {
  const { timeZone } = useAddey();
  const now = new Date();
  const on = activeWindow(campaign.windows, now);
  if (!campaign.isActive) return <>made {dayMonth(campaign.createdAt, timeZone)}, switched off</>;
  const until = on?.endsAt ?? campaign.nextChangeAt;
  return (
    <>
      Now showing <b className="font-semibold text-[#121414]">{on ? on.label || 'a window' : 'your fallback'}</b>
      {until && ` until ${dayTime(until, timeZone)}`}
    </>
  );
}

/** What people would get at any moment. Worked out by the same rule the codes use. */
function PreviewDate({ campaign }: { campaign: CampaignDetail }) {
  const { timeZone } = useAddey();
  const [at, setAt] = useState(() => wallClock(timeZone, new Date()));
  const then = at && resolveCampaignDestination(campaign, campaign.windows, fromWallClock(timeZone, at));
  return (
    <section aria-label="Preview a date" className={cn(CARD, 'p-4')}>
      <h2 className="mb-2.5 text-[13.5px] font-semibold">What shows on…</h2>
      <Text label="Date and time" type="datetime-local" value={at} onChange={(e) => setAt(e.target.value.slice(0, 16))} />
      {then && (
        <p className="mt-3 rounded-[8px] bg-[#f5f6f6] px-3 py-2.5 text-[12.5px] leading-[18px]" aria-live="polite">
          <span className="block font-semibold">{then.type === 'text' ? 'Your message' : (then.label ?? (then.windowId ? 'A window' : 'Your fallback'))}</span>
          <span className="block break-words text-[#5b6060]">{then.type === 'text' ? `“${then.text}”` : `→ ${bareUrl(then.url)}`}</span>
        </p>
      )}
    </section>
  );
}
