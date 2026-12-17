/** Banners under everyone's emails, and when each one shows. */
import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { useMutation, useQuery } from '@tanstack/react-query';
import { CopyPlus, Ellipsis, ImageUp, Images, PenLine, Plus, Trash2 } from '@shared/components/icons';
import { toast } from 'sonner';
import { plural } from '@shared/lib/desk-format';
import { toastError } from '@shared/lib/errors';
import { useTRPC } from '@shared/lib/trpc';
import { cn } from '@shared/lib/utils';
import { FloatingNew, PageHead, Pick } from '@shared/components/prodesk/page';
import { Empty, SmallLoading } from '@shared/components/prodesk/states';
import { Timeline, monthsFrom } from '@shared/components/prodesk/timeline';
import { CARD, Chip, IconBtn, Switch, buttonClass } from '@shared/components/prodesk/ui';
import { useConfirm } from '@shared/components/ui/confirm-dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@shared/components/ui/dropdown-menu';
import { campaignDates, stateChip, stateOf } from '../parts/campaign';
import { SmallError } from '../parts/states';
import { useSigkitt, type Campaign } from '../sigkitt';
import { useSigkittInvalidate } from '../use-invalidate';

export function useCampaigns() {
  const trpc = useTRPC();
  return useQuery(trpc.sigkitt.campaigns.list.queryOptions({ brandId: useSigkitt().brand.id }));
}

export function CampaignsPage() {
  const { brand } = useSigkitt();
  const campaigns = useCampaigns();
  if (!campaigns.data) return campaigns.isError ? <SmallError what="your campaigns" onRetry={() => void campaigns.refetch()} /> : <SmallLoading />;
  const list = campaigns.data;
  const dated = list.filter((c) => ['live', 'scheduled', 'ended'].includes(stateOf(c)));
  return (
    <>
      <PageHead title="Campaigns" sub="A banner under everyone’s emails. It switches on and off by itself.">
        {list.length > 0 && (
          <Link href="/campaigns/new" className={buttonClass('app', 'max-md:hidden')}>
            <Plus className="h-4 w-4" aria-hidden /> New campaign
          </Link>
        )}
      </PageHead>
      {list.length === 0 ? (
        <Empty
          icon={<Images />}
          title="No campaigns yet"
          actions={
            <Link href="/campaigns/new" className={buttonClass('app')}>
              New campaign
            </Link>
          }
          note="Campaigns are included. They never cost extra."
        >
          Put a banner under every signature in {brand.name}: a new menu, Christmas bookings, a hiring post.
        </Empty>
      ) : (
        <>
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {list.map((c) => (
              <CampaignCard key={c.id} campaign={c} />
            ))}
          </ul>
          {dated.length > 0 && <ScheduleCard campaigns={dated} />}
          <FloatingNew href="/campaigns/new" label="New campaign" />
        </>
      )}
    </>
  );
}

function CampaignCard({ campaign: c }: { campaign: Campaign }) {
  const trpc = useTRPC();
  const confirm = useConfirm();
  const [, navigate] = useLocation();
  const { brand, departments, timeZone } = useSigkitt();
  const { afterCampaignChange } = useSigkittInvalidate();
  const onError = (e: unknown) => toastError(e);
  const after = { onSuccess: () => void afterCampaignChange(), onError };
  const setActive = useMutation(trpc.sigkitt.campaigns.setActive.mutationOptions(after));
  const remove = useMutation(trpc.sigkitt.campaigns.remove.mutationOptions(after));
  const copy = useMutation(
    trpc.sigkitt.campaigns.save.mutationOptions({
      onError,
      onSuccess: async ({ id }) => {
        await afterCampaignChange();
        navigate(`/campaigns/${id}`);
      },
    }),
  );
  const chip = stateChip(c, timeZone);
  const state = stateOf(c);
  const path = `/campaigns/${c.id}`;
  const where = c.departmentIds?.map((id) => departments.find((d) => d.id === id)?.name).filter(Boolean).join(', ') ?? 'All departments';
  // A draft goes live from its own screen, where what's missing is shown.
  const canSwitch = state !== 'draft' && state !== 'ended' && state !== 'needs-banner';

  const duplicate = () =>
    copy.mutate({
      brandId: brand.id,
      draft: true,
      name: `${c.name.slice(0, 72)} (copy)`,
      linkUrl: c.linkUrl,
      startsAt: null,
      endsAt: null,
      departmentIds: c.departmentIds,
      rotationMode: c.rotationMode,
      banners: c.banners.map(({ imageUrl, imageKey, linkUrl }) => ({ imageUrl, imageKey, linkUrl })),
    });
  const askRemove = async () => {
    const sure = await confirm({
      title: `Delete ${c.name}?`,
      description: `${state === 'live' ? 'Its banner leaves everyone’s emails. ' : ''}${c.clicks ? `Its ${plural(c.clicks, 'click')} stay in your totals, but not under its name.` : 'This can’t be undone.'}`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (sure) remove.mutate({ brandId: brand.id, id: c.id }, { onSuccess: () => toast.success(`${c.name} was deleted`) });
  };

  return (
    <li className={cn(CARD, 'flex flex-col p-3')}>
      <Link
        href={path}
        aria-label={`Open ${c.name}`}
        className="block overflow-hidden rounded-[8px] bg-[var(--app-pale)] outline-none focus-visible:ring-2 focus-visible:ring-[#121414]"
      >
        {c.banners[0] ? (
          <img src={c.banners[0].imageUrl} alt="" loading="lazy" className="h-[92px] w-full object-contain" />
        ) : (
          <span className="flex h-[92px] items-center justify-center gap-2 text-[12.5px] font-medium text-[var(--app-text)]">
            <ImageUp className="h-4 w-4" aria-hidden /> Add a banner to go live
          </span>
        )}
      </Link>
      <div className="mt-2.5 flex min-h-9 items-center gap-1 pl-1">
        <Link href={path} className="min-w-0 flex-1 truncate text-[14px] font-semibold outline-none hover:underline focus-visible:ring-2 focus-visible:ring-[#121414]">
          {c.name}
        </Link>
        {canSwitch && (
          <Switch
            label={`${c.isActive ? 'Switch off' : 'Switch on'} ${c.name}`}
            on={c.isActive}
            disabled={setActive.isPending}
            onChange={(on) => setActive.mutate({ brandId: brand.id, id: c.id, on })}
          />
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconBtn label={`More for ${c.name}`}>
              <Ellipsis className="h-4 w-4" />
            </IconBtn>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => navigate(path)}>
              <PenLine className="h-4 w-4" aria-hidden /> Edit
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={duplicate}>
              <CopyPlus className="h-4 w-4" aria-hidden /> Duplicate
            </DropdownMenuItem>
            <DropdownMenuItem destructive onSelect={() => void askRemove()}>
              <Trash2 className="h-4 w-4" aria-hidden /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <p className="px-1 text-[12px] leading-[18px] text-[#6c7272]">
        {campaignDates(c, timeZone)} · {plural(c.clicks, 'click')}
      </p>
      <p className="truncate px-1 text-[12px] leading-[18px] text-[#6c7272]">{where}</p>
      <div className="mt-2 flex flex-wrap gap-1.5 px-1">
        <Chip tone={chip.tone}>{chip.name}</Chip>
        {c.banners.length > 0 && (
          <Chip>
            {plural(c.banners.length, 'banner')}
            {c.banners.length > 1 && ` · ${c.rotationMode === 'random' ? 'random' : 'in order'}`}
          </Chip>
        )}
      </div>
    </li>
  );
}

const STATE_COLOUR = { live: '#7541b8', scheduled: '#c9b3ea', ended: '#cfd2d3' } as const;

/** All of them along one calendar. */
function ScheduleCard({ campaigns }: { campaigns: Campaign[] }) {
  const { timeZone } = useSigkitt();
  const [months, setMonths] = useState<'1' | '3'>('3');
  const stretch = monthsFrom(timeZone, Number(months));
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
        stretch={stretch}
        rows={campaigns.map((c) => ({
          id: c.id,
          name: c.name,
          href: `/campaigns/${c.id}`,
          fallback: '',
          bars: [
            {
              id: c.id,
              label: campaignDates(c, timeZone),
              color: STATE_COLOUR[stateOf(c) as keyof typeof STATE_COLOUR],
              startsAt: c.startsAt ?? c.createdAt,
              // Without an end it runs off the right of the calendar.
              endsAt: c.endsAt ?? new Date(stretch.to.getTime() + 86_400_000),
            },
          ],
        }))}
      />
      {campaigns.length > 1 && <p className="mt-2 text-[12px] text-[#6c7272]">When two show for the same people, the one that started last wins.</p>}
    </section>
  );
}
