import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarRange, Ellipsis, Eye, FilePen, Link2, Rows3, Trash2 } from '@shared/components/icons';
import { toast } from 'sonner';
import { useTRPC } from '@shared/lib/trpc';
import { toastError } from '@shared/lib/errors';
import { cn, formatNumber } from '@shared/lib/utils';
import { useConfirm } from '@shared/components/ui/confirm-dialog';
import { Btn, CARD, Chip, EYEBROW, IconBtn, buttonClass } from '@shared/components/prodesk/ui';
import { CodeQr } from '@shared/components/prodesk/code-qr';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@shared/components/ui/dropdown-menu';
import type { RouterOutputs } from '@server/trpc/router';
import { parseBulkRows } from '@server/modules/short-links/bulk-rows';
import { useAddey } from '../addey';
import { ago, plural, toAddress, type LinkDraft } from '../format';
import { useDeleteCode } from '../parts/delete-code';
import { codeName, codePath, useGoLive } from '../parts/go-live';
import { PageHead, Pick } from '@shared/components/prodesk/page';
import { EMPTY_SCHEDULE, scheduleIssue } from '../parts/schedule';
import { Empty, Grey } from '@shared/components/prodesk/states';
import { SmallError } from '../parts/states';
import { problemsIn, type BulkDraft } from './bulk';
import type { CampaignDraft } from './new-campaign';

type Kind = 'link' | 'campaign' | 'bulk';
type Ready = RouterOutputs['addey']['drafts']['ready'][number];

const KINDS: Record<Kind, { name: string; icon: typeof Link2 }> = {
  link: { name: 'Link', icon: Link2 },
  campaign: { name: 'Campaign', icon: CalendarRange },
  bulk: { name: 'Bulk', icon: Rows3 },
};

/** What's left to do on something unfinished, and where to go on with it. */
function unfinished({ id, kind, content }: LinkDraft): { tone: 'blue' | 'amber'; status: string; href: string } {
  if (kind === 'link') {
    const ok = toAddress(String((content as { url?: string }).url ?? ''));
    return { tone: ok ? 'blue' : 'amber', status: ok ? 'Not saved yet' : 'Missing destination', href: `/new?draft=${id}` };
  }
  if (kind === 'campaign') {
    const draft = { ...EMPTY_SCHEDULE, ...(content as Partial<CampaignDraft>) };
    const status = !draft.name?.trim() ? 'Needs a name' : scheduleIssue(draft) ? 'Schedule unfinished' : 'Ready to review';
    // The page itself steps back to the first thing that's missing.
    return { tone: 'blue', status, href: `/campaigns/new?draft=${id}&step=3` };
  }
  const rows = parseBulkRows((content as Partial<BulkDraft>).text ?? '');
  const bad = problemsIn(rows).filter(Boolean).length;
  return {
    tone: bad ? 'amber' : 'blue',
    status: bad ? (bad === 1 ? '1 row needs a fix' : `${formatNumber(bad)} rows need a fix`) : `${plural(rows.length, 'row')} ready`,
    href: `/bulk?draft=${id}`,
  };
}

export function DraftsPage() {
  const trpc = useTRPC();
  const { brand } = useAddey();
  const drafts = useQuery(trpc.addey.drafts.queryOptions({ brandId: brand.id }));
  const [show, setShow] = useState<'all' | Kind>('all');

  const all = drafts.data ? [...drafts.data.unfinished, ...drafts.data.ready] : [];
  const of = (kind: Kind) => all.filter((d) => d.kind === kind).length;
  const wanted = (d: { kind: string }) => show === 'all' || d.kind === show;

  return (
    <>
      <PageHead title="Saved drafts" sub="Pick up where you left off. Drafts are free: you only pay once a code goes live." />
      {drafts.isError ? (
        <SmallError what="your drafts" onRetry={() => void drafts.refetch()} />
      ) : drafts.isPending ? (
        <Grey className="h-[280px]" />
      ) : all.length === 0 ? (
        <Empty
          icon={<FilePen />}
          title="No saved drafts"
          actions={
            <Link href="/new" className={buttonClass('app')}>
              New link
            </Link>
          }
        >
          Start a link and leave. We keep it here so you can finish it later.
        </Empty>
      ) : (
        <>
          <Pick
            label="Show"
            value={show}
            onChange={setShow}
            className="mb-4"
            options={[
              { id: 'all', name: `All ${all.length}` },
              { id: 'link', name: `Links ${of('link')}` },
              { id: 'campaign', name: `Campaigns ${of('campaign')}` },
              { id: 'bulk', name: `Bulk ${of('bulk')}` },
            ]}
          />
          {all.some(wanted) ? (
            <div className={cn(CARD, 'max-md:border-0')}>
              <div className={cn(EYEBROW, COLUMNS, 'rounded-t-[12px] border-b border-[#e2e4e5] bg-[#f5f6f6] px-4 py-2.5 max-md:hidden')} aria-hidden>
                <span>Draft</span>
                <span>Type</span>
                <span>Status</span>
                <span>Last edited</span>
                <span />
              </div>
              <ul className="max-md:space-y-2.5 md:divide-y md:divide-[#eceeee]">
                {drafts.data.unfinished.filter(wanted).map((d) => (
                  <UnfinishedRow key={d.id} draft={d} />
                ))}
                {drafts.data.ready.filter(wanted).map((c) => (
                  <ReadyRow key={c.id} code={c} />
                ))}
              </ul>
            </div>
          ) : (
            <Empty
              icon={<FilePen />}
              title="Nothing here"
              actions={
                <Btn look="outline" onClick={() => setShow('all')}>
                  Show all drafts
                </Btn>
              }
            >
              There are no drafts of this kind.
            </Empty>
          )}
          <p className="mt-4 text-center text-[12.5px] text-[#6c7272]">Nothing is published until you switch a code on.</p>
        </>
      )}
    </>
  );
}

const COLUMNS = 'md:grid md:grid-cols-[minmax(0,1.6fr)_120px_minmax(0,1fr)_130px_150px] md:items-center md:gap-4';

function Row({
  art,
  name,
  kind,
  status,
  edited,
  children,
}: {
  art: React.ReactNode;
  name: string;
  kind: Kind;
  status: React.ReactNode;
  edited: Date;
  children: React.ReactNode;
}) {
  const { timeZone } = useAddey();
  const { name: type, icon: Icon } = KINDS[kind];
  return (
    <li className={cn(COLUMNS, 'px-4 py-3 text-[13px] max-md:rounded-[12px] max-md:border max-md:border-[#e2e4e5]')}>
      <div className="flex min-w-0 items-center gap-3">
        {art}
        <p className="truncate font-semibold">{name}</p>
      </div>
      <p className="flex items-center gap-1.5 text-[12.5px] text-[#5b6060] max-md:hidden">
        <Icon className="h-3.5 w-3.5" aria-hidden /> {type}
      </p>
      <div className="flex flex-wrap items-center gap-2 max-md:mt-2">
        {status}
        <span className="text-[12px] text-[#6c7272] md:hidden">
          {type} · {ago(edited, timeZone)}
        </span>
      </div>
      <p className="text-[12.5px] text-[#5b6060] max-md:hidden">{ago(edited, timeZone)}</p>
      <div className="flex items-center justify-end gap-1 max-md:mt-2">{children}</div>
    </li>
  );
}

function UnfinishedRow({ draft }: { draft: LinkDraft }) {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const { brand } = useAddey();
  const { tone, status, href } = unfinished(draft);
  const Icon = KINDS[draft.kind].icon;
  const remove = useMutation({
    ...trpc.addey.removeDraft.mutationOptions(),
    onSuccess: () => {
      toast.success('Draft deleted');
      void qc.invalidateQueries(trpc.addey.drafts.pathFilter());
    },
    onError: (e) => toastError(e),
  });
  const ask = async () => {
    const sure = await confirm({
      title: `Delete “${draft.name}”?`,
      description: 'This draft was never saved as a code, so nothing printed depends on it. It can’t be brought back.',
      confirmLabel: 'Delete',
      cancelLabel: 'Keep it',
      destructive: true,
    });
    if (sure) remove.mutate({ brandId: brand.id, id: draft.id });
  };
  return (
    <Row
      art={
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[8px] bg-[#e3f4fd] text-[#0e8fc7]" aria-hidden>
          <Icon className="h-4 w-4" />
        </span>
      }
      name={draft.name}
      kind={draft.kind}
      status={<Chip tone={tone}>{status}</Chip>}
      edited={draft.updatedAt}
    >
      <Link href={href} className={buttonClass('outline', 'md:h-8')} aria-label={`Continue with ${draft.name}`}>
        Continue
      </Link>
      <IconBtn label={`Delete ${draft.name}`} className="text-[#b42318]" disabled={remove.isPending} onClick={() => void ask()}>
        <Trash2 className="h-4 w-4" />
      </IconBtn>
    </Row>
  );
}

/** Saved as a code, never switched on. */
function ReadyRow({ code }: { code: Ready }) {
  const { switchOn, busy } = useGoLive();
  const deleteCode = useDeleteCode();
  const [, navigate] = useLocation();
  const name = codeName(code);
  return (
    <Row
      art={<CodeQr slug={code.slug} config={code.qrConfig} size={36} bare className="shrink-0" />}
      name={name}
      kind={code.kind}
      status={<Chip tone="green">Ready to go live</Chip>}
      edited={code.updatedAt}
    >
      <Btn look="outline" className="md:h-8" disabled={busy === code.id} onClick={() => switchOn(code)} aria-label={`Switch on ${name}`}>
        Switch on
      </Btn>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <IconBtn label={`More for ${name}`}>
            <Ellipsis className="h-4 w-4" />
          </IconBtn>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-40">
          <DropdownMenuItem onSelect={() => navigate(codePath(code))}>
            <Eye className="h-4 w-4" /> Open
          </DropdownMenuItem>
          <DropdownMenuItem destructive onSelect={() => deleteCode(code)}>
            <Trash2 className="h-4 w-4" /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </Row>
  );
}
