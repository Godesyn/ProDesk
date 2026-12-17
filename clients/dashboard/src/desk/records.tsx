import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { Bell, ChevronRight, CreditCard, Inbox, Users } from '@shared/components/icons';
import { cn } from '@shared/lib/utils';
import { AppTile } from '@shared/components/prodesk/app-tile';
import { CARD, IconBtn, Orb, ago, useDismiss } from '@shared/components/prodesk/ui';
import { useDeskRecords, useMarkRecordsRead, type DeskRecord } from './use-desk';

type OpenRecord = (record: { app: string; path: string | null }) => void;

const SOURCE: Record<DeskRecord['app'], string> = {
  addey: 'Addey',
  sigkitt: 'SigKitt',
  strategist: 'Strategist',
  team: 'Team',
  billing: 'Billing',
};

function SourceIcon({ app }: { app: DeskRecord['app'] }): ReactNode {
  if (app === 'addey' || app === 'sigkitt') return <AppTile app={app} className="h-7 w-7" />;
  if (app === 'strategist') return <Orb className="h-7 w-7" />;
  const Icon = app === 'team' ? Users : CreditCard;
  return (
    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[5px] bg-[#eef0f0] text-[#4b4f4f]">
      <Icon className="h-3.5 w-3.5" />
    </span>
  );
}

function RecordRow({ record, onOpen }: { record: DeskRecord; onOpen: OpenRecord }) {
  const body = (
    <>
      <SourceIcon app={record.app} />
      <span className="min-w-0 flex-1">
        <span className="block text-[12.5px] font-medium leading-[17px] [overflow-wrap:anywhere]">{record.title}</span>
        <span className="mt-0.5 block text-[11px] text-[#6c7272]">
          {SOURCE[record.app]} · {ago(record.createdAt)}
        </span>
      </span>
      {record.unread && (
        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#2873ff]">
          <span className="sr-only">New</span>
        </span>
      )}
    </>
  );
  const look = cn('flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left', record.unread && 'bg-[#f0f6ff]');
  return record.path ? (
    <button
      type="button"
      onClick={() => onOpen(record)}
      className={cn(look, 'outline-none hover:bg-[#f5f6f6] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#121414]')}
    >
      {body}
    </button>
  ) : (
    <div className={look}>{body}</div>
  );
}

function RecordList({ brandId, attentionOnly, onOpen }: { brandId: string; attentionOnly: boolean; onOpen: OpenRecord }) {
  const { data, isLoading, isError, refetch } = useDeskRecords(brandId, attentionOnly);
  if (isLoading) {
    return (
      <div role="status" aria-label="Loading" className="space-y-3 p-3.5">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex gap-2.5">
            <span className="h-7 w-7 animate-pulse rounded-[5px] bg-[#eef0f0]" />
            <span className="h-7 flex-1 animate-pulse rounded-[5px] bg-[#eef0f0]" />
          </div>
        ))}
      </div>
    );
  }
  if (isError) {
    return (
      <p className="px-4 py-8 text-center text-[12.5px] text-[#6c7272]">
        Couldn’t load this.{' '}
        <button type="button" className="font-medium text-[#121414] underline" onClick={() => void refetch()}>
          Try again
        </button>
      </p>
    );
  }
  if (!data?.items.length) {
    const Icon = attentionOnly ? Bell : Inbox;
    return (
      <div className="px-6 py-10 text-center">
        <Icon className="mx-auto h-5 w-5 text-[#9aa0a0]" strokeWidth={1.75} />
        <p className="mt-2.5 text-[13px] font-medium">{attentionOnly ? 'Nothing needs you' : 'No records yet'}</p>
        <p className="mt-1 text-[12px] leading-[17px] text-[#6c7272]">
          {attentionOnly
            ? 'We’ll tell you here if a code stops working or is about to be deleted.'
            : 'When a code goes live or a teammate joins, it’s written down here.'}
        </p>
      </div>
    );
  }
  return (
    <ul className="divide-y divide-[#f0f2f2]">
      {data.items.map((r) => (
        <li key={r.id}>
          <RecordRow record={r} onOpen={onOpen} />
        </li>
      ))}
    </ul>
  );
}

function MarkAllRead({ brandId, attentionOnly }: { brandId: string; attentionOnly: boolean }) {
  const { data } = useDeskRecords(brandId, attentionOnly);
  const mark = useMarkRecordsRead(brandId);
  if (!data?.items.some((r) => r.unread)) return null;
  return (
    <button
      type="button"
      disabled={mark.isPending}
      onClick={() => mark.mutate({ brandId })}
      className="min-h-9 rounded-[5px] px-1.5 text-[12px] text-[#4b4f4f] underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-[#121414] disabled:opacity-50 md:min-h-7"
    >
      Mark all read
    </button>
  );
}

const TITLE = { records: 'Records', notifications: 'Notifications' };

/** Beside the sidebar, over the page. */
export function RecordsPopover({
  anchor,
  brandId,
  attentionOnly,
  onOpen,
  onSettings,
  onClose,
}: {
  anchor: RefObject<HTMLElement | null>;
  brandId: string;
  attentionOnly: boolean;
  onOpen: OpenRecord;
  onSettings: () => void;
  onClose: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  useDismiss([box, anchor], onClose);
  useEffect(() => box.current?.focus(), []);
  const title = attentionOnly ? TITLE.notifications : TITLE.records;
  return (
    <div
      ref={box}
      role="dialog"
      aria-label={title}
      tabIndex={-1}
      className={cn(
        'absolute left-[calc(100%+8px)] z-40 flex max-h-[min(560px,80vh)] w-[330px] flex-col overflow-hidden rounded-[12px] border border-[#e2e4e5] bg-white shadow-[0_16px_44px_rgba(0,0,0,.14)] outline-none',
        attentionOnly ? 'bottom-3' : 'top-14',
      )}
    >
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-[#eceeee] pl-3.5 pr-2">
        <h2 className="text-[13.5px] font-semibold">{title}</h2>
        <MarkAllRead brandId={brandId} attentionOnly={attentionOnly} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <RecordList brandId={brandId} attentionOnly={attentionOnly} onOpen={onOpen} />
      </div>
      <button
        type="button"
        onClick={onSettings}
        className="flex h-10 shrink-0 items-center justify-between border-t border-[#eceeee] px-3.5 text-[12px] text-[#4b4f4f] outline-none hover:bg-[#f5f6f6] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#121414]"
      >
        Notification settings <ChevronRight className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

/** The whole page, for phones and for a direct link. */
export function RecordsPage({
  brandId,
  attentionOnly,
  onToggleAttention,
  onOpen,
}: {
  brandId: string;
  attentionOnly: boolean;
  onToggleAttention: () => void;
  onOpen: OpenRecord;
}) {
  return (
    <div className="mx-auto w-full max-w-[680px] px-4 pb-6 pt-4 md:py-8">
      <div className="mb-3 flex items-center justify-between">
        <h1 className="text-[22px] font-semibold tracking-[-0.02em]">{attentionOnly ? TITLE.notifications : TITLE.records}</h1>
        <div className="flex items-center gap-1">
          <MarkAllRead brandId={brandId} attentionOnly={attentionOnly} />
          <IconBtn
            label={attentionOnly ? 'Show all records' : 'Only what needs you'}
            aria-pressed={attentionOnly}
            onClick={onToggleAttention}
            className={cn(attentionOnly && 'bg-[#121414] text-white hover:bg-[#2b2f2f]')}
          >
            <Bell className="h-4 w-4" />
          </IconBtn>
        </div>
      </div>
      <div className={cn(CARD, 'overflow-hidden')}>
        <RecordList brandId={brandId} attentionOnly={attentionOnly} onOpen={onOpen} />
      </div>
    </div>
  );
}
