import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'wouter';
import { ArrowLeft, FileText, MessageCircleQuestion, Paperclip, Plus, X } from '../icons';
import { toast } from 'sonner';
import type { DeskApp } from '@server/modules/desk/apps';
import type { RouterOutputs } from '@server/trpc/router';
import { useCurrentUser } from '../../auth/auth-context';
import { toastError } from '../../lib/errors';
import { cn } from '../../lib/utils';
import {
  CATEGORY_LABEL,
  CATEGORY_OPTIONS,
  PRIORITY_LABEL,
  PRIORITY_OPTIONS,
  formatTicketTime,
  uploadTicketAttachment,
  type SupportAttachment,
  type TicketCategory,
  type TicketComment,
  type TicketPriority,
} from '../../pages/support/model';
import { useCreateSupportTicket, useSupportReply, useSupportTicket, useSupportTickets } from '../../pages/support/use-support';
import { PRODESK_APPS } from './app-tile';
import { LongText, PageHead, Select, Text } from './page';
import { Empty, Grey, LoadError } from './states';
import { Btn, CARD, Chip, IconBtn, Modal, ago } from './ui';

type Ticket = RouterOutputs['support']['list']['items'][number];

export const isOpenTicket = (t: Pick<Ticket, 'status'>) => t.status === 'open' || t.status === 'in_progress';

/** Whose turn it is, which is what someone waiting wants to know. */
function TicketChip({ ticket: t }: { ticket: Pick<Ticket, 'status' | 'lastActorRole'> }) {
  if (!isOpenTicket(t)) return <Chip tone="green">Solved</Chip>;
  return t.lastActorRole === 'support' ? <Chip tone="amber">We replied</Chip> : <Chip tone="blue">Waiting on us</Chip>;
}

/**
 * Asking the ProDesk team for help from inside an app, at `/support` and
 * `/support/<ticket>`. The list and the conversation sit side by side on a
 * computer, and are two screens on a phone.
 */
export function SupportDesk({ app, ticketId }: { app: DeskApp; ticketId?: string }) {
  const [, navigate] = useLocation();
  const [asking, setAsking] = useState(false);
  const { data, isError, refetch } = useSupportTickets();
  const tickets = data?.items;
  const open = ticketId ?? tickets?.[0]?.id;

  return (
    <>
      <div className={cn(ticketId && 'max-md:hidden')}>
        <PageHead title="Support" sub={`Talk to the ProDesk team about ${PRODESK_APPS[app].name}.`}>
          <Btn look="app" onClick={() => setAsking(true)}>
            <Plus className="h-4 w-4" aria-hidden /> New ticket
          </Btn>
        </PageHead>
      </div>

      {isError ? (
        <LoadError what="your tickets" onRetry={() => void refetch()} />
      ) : !tickets ? (
        <Grey className="h-[420px]" />
      ) : !tickets.length && !ticketId ? (
        <Empty
          icon={<MessageCircleQuestion />}
          title="No open tickets"
          actions={
            <Btn look="app" onClick={() => setAsking(true)}>
              <Plus className="h-4 w-4" aria-hidden /> New ticket
            </Btn>
          }
        >
          Ask a question or report a problem. We answer here and by email.
        </Empty>
      ) : (
        <div className="gap-3 md:grid md:h-[calc(100dvh-240px)] md:min-h-[420px] md:grid-cols-[minmax(220px,300px)_minmax(0,1fr)]">
          <ul className={cn(CARD, 'divide-y divide-[#f0f2f2] overflow-y-auto', ticketId && 'max-md:hidden')}>
            {tickets.map((t) => (
              <li key={t.id}>
                <Link
                  href={`/support/${t.id}`}
                  aria-current={t.id === open ? 'true' : undefined}
                  className={cn(
                    'block border-l-[3px] border-transparent px-4 py-3 outline-none hover:bg-[#fafbfb] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#121414]',
                    t.id === open && 'md:border-[var(--app,#121414)] md:bg-[var(--app-pale,#f5f6f6)]',
                  )}
                >
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-[13.5px] font-semibold leading-5">{t.subject}</span>
                    <span className="shrink-0 text-[11.5px] text-[#6c7272]">{ago(new Date(t.lastReplyAt ?? t.updatedAt))}</span>
                  </span>
                  <span className="mb-1.5 mt-0.5 block truncate text-[12.5px] leading-[18px] text-[#5b6060]">{t.preview}</span>
                  <TicketChip ticket={t} />
                </Link>
              </li>
            ))}
          </ul>
          {open && <Conversation key={open} id={open} className={cn(!ticketId && 'max-md:hidden')} />}
        </div>
      )}

      {asking && (
        <NewTicket
          onClose={() => setAsking(false)}
          onSent={(id) => {
            setAsking(false);
            navigate(`/support/${id}`);
          }}
        />
      )}
    </>
  );
}

function Conversation({ id, className }: { id: string; className?: string }) {
  const { data, isError } = useSupportTicket(id);
  const reply = useSupportReply(id);
  const [text, setText] = useState('');
  const files = useFiles(id);
  const end = useRef<HTMLDivElement>(null);
  const count = data?.comments.length;
  // The newest message is the one to read. Moves only this box, not the page.
  useEffect(() => {
    const box = end.current?.parentElement;
    box?.scrollTo(0, box.scrollHeight);
  }, [count]);

  if (isError) {
    return (
      <section className={cn(CARD, className)}>
        <Empty
          icon={<MessageCircleQuestion />}
          title="We can’t find this ticket"
          actions={
            <Link href="/support" className="text-[13px] font-medium underline underline-offset-2">
              See all your tickets
            </Link>
          }
        >
          It may have been removed, or it was sent from another account.
        </Empty>
      </section>
    );
  }
  if (!data) return <Grey className={cn('min-h-[320px]', className)} />;

  const { ticket } = data;
  const closed = ticket.status === 'closed';
  const send = (e: FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (!body || reply.isPending || files.busy) return;
    reply.mutate(
      { ticketId: id, body, attachments: files.list },
      {
        onSuccess: () => {
          setText('');
          files.clear();
        },
        onError: (err) => toastError(err),
      },
    );
  };

  return (
    <section aria-label={ticket.subject} className={cn(CARD, 'flex min-h-0 flex-col overflow-hidden', className)}>
      <header className="flex items-center gap-2 border-b border-[#eceeee] px-4 py-3">
        <Link
          href="/support"
          aria-label="All tickets"
          className="-ml-2 grid h-10 w-10 shrink-0 place-items-center rounded-[6px] outline-none focus-visible:ring-2 focus-visible:ring-[#121414] md:hidden"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden />
        </Link>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[14px] font-semibold leading-5">{ticket.subject}</h2>
          <p className="truncate text-[12px] leading-4 text-[#6c7272]">
            #{ticket.ticketNumber} · {CATEGORY_LABEL[ticket.category]} · {PRIORITY_LABEL[ticket.priority]}
          </p>
        </div>
        <TicketChip ticket={ticket} />
      </header>
      <div className="min-h-[240px] flex-1 space-y-3 overflow-y-auto bg-[#fafbfb] p-4" aria-live="polite">
        {data.comments.map((c) => (
          <Message key={c.id} comment={c} />
        ))}
        <div ref={end} />
      </div>
      {closed ? (
        <p className="border-t border-[#eceeee] px-4 py-3.5 text-[12.5px] text-[#6c7272]">This ticket is closed. Open a new one if you still need help.</p>
      ) : (
        <form onSubmit={send} className="border-t border-[#eceeee] p-3">
          <FileChips files={files.list} onRemove={files.remove} className="mb-2" />
          <div className="flex items-end gap-2">
            <textarea
              aria-label="Your reply"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) e.currentTarget.form?.requestSubmit();
              }}
              rows={1}
              placeholder="Write a reply…"
              className="field-sizing-content max-h-40 min-h-10 flex-1 resize-none rounded-[8px] border border-[#dcdfe0] bg-white px-3 py-2 text-[16px] leading-[22px] outline-none placeholder:text-[#8a8f8f] focus:border-[var(--app,#8a8f8f)] md:text-[13.5px]"
            />
            <AttachButton files={files} />
            <Btn type="submit" className="h-10 md:h-10" disabled={!text.trim() || reply.isPending || files.busy}>
              {reply.isPending ? 'Sending…' : 'Send'}
            </Btn>
          </div>
        </form>
      )}
    </section>
  );
}

function Message({ comment: c }: { comment: Pick<TicketComment, 'authorRole' | 'body' | 'attachments' | 'createdAt'> }) {
  const ours = c.authorRole === 'support';
  return (
    <div
      className={cn(
        'w-fit max-w-[min(440px,88%)] rounded-[12px] border px-3.5 py-2.5 text-[13.5px] leading-5',
        ours ? 'ml-auto border-[color-mix(in_srgb,var(--app,#c3c8c9)_35%,white)] bg-[var(--app-pale,#eef0f0)]' : 'border-[#e2e4e5] bg-white',
      )}
    >
      <p className="mb-0.5 text-[12px]">
        <span className="font-semibold">{ours ? 'ProDesk support' : 'You'}</span>
        <span className="text-[#5b6060]"> · {formatTicketTime(c.createdAt)}</span>
      </p>
      <p className="whitespace-pre-wrap break-words">{c.body}</p>
      <FileChips files={c.attachments ?? []} className="mt-2" />
    </div>
  );
}

function NewTicket({ onClose, onSent }: { onClose: () => void; onSent: (id: string) => void }) {
  const { data: user } = useCurrentUser();
  const create = useCreateSupportTicket();
  const files = useFiles('drafts');
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<TicketCategory>('general');
  const [priority, setPriority] = useState<TicketPriority>('medium');
  const [email, setEmail] = useState('');
  const [body, setBody] = useState('');
  const [checked, setChecked] = useState(false);
  const problems = {
    subject: subject.trim().length < 3 && 'Give it a short title, 3 letters or more.',
    email: !!email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim()) && 'Enter a full email address, or leave this empty.',
    body: !body.trim() && 'Tell us what’s happening.',
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setChecked(true);
    if (problems.subject || problems.email || problems.body || create.isPending || files.busy) return;
    create.mutate(
      { subject: subject.trim(), category, priority, body: body.trim(), attachments: files.list, contactEmail: email.trim() || undefined },
      {
        onSuccess: (ticket) => {
          toast.success(`Sent. We’ll reply here and by email (ticket #${ticket.ticketNumber}).`);
          onSent(ticket.id);
        },
        onError: (err) => toastError(err),
      },
    );
  };
  const error = (key: keyof typeof problems) => (checked && problems[key]) || undefined;

  return (
    <Modal title="New ticket" focusFirst="input" onClose={onClose} className="max-w-[520px]">
      <form onSubmit={submit} noValidate className="space-y-4 p-5">
        <Text
          label="Subject"
          value={subject}
          maxLength={200}
          onChange={(e) => setSubject(e.target.value)}
          error={error('subject')}
          placeholder="QR not scanning on matte print"
        />
        <div className="grid grid-cols-2 gap-3">
          <Select label="About" value={category} onChange={setCategory} options={CATEGORY_OPTIONS.map((id) => ({ id, name: CATEGORY_LABEL[id] }))} />
          <Select label="Priority" value={priority} onChange={setPriority} options={PRIORITY_OPTIONS.map((id) => ({ id, name: PRIORITY_LABEL[id] }))} />
        </div>
        <LongText
          label="Message"
          rows={5}
          value={body}
          maxLength={10_000}
          onChange={(e) => setBody(e.target.value)}
          error={error('body')}
          placeholder="What were you doing, and what went wrong?"
        />
        <div>
          <FileChips files={files.list} onRemove={files.remove} className="mb-2" />
          <AttachButton files={files} words />
        </div>
        <Text
          label="Where should we reply?"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={error('email')}
          hint={`Leave empty to use ${user?.email ?? 'your account’s email'}.`}
          placeholder={user?.email ?? 'you@company.com'}
        />
        <div className="flex justify-end gap-2 pt-1 max-md:[&>*]:h-11 max-md:[&>*]:flex-1">
          <Btn look="outline" onClick={onClose}>
            Cancel
          </Btn>
          <Btn look="app" type="submit" disabled={create.isPending || files.busy}>
            {create.isPending ? 'Sending…' : files.busy ? 'Adding files…' : 'Send ticket'}
          </Btn>
        </div>
      </form>
    </Modal>
  );
}

/* ── Files ──────────────────────────────────────────────────────────────── */

const MAX_FILES = 20;

/** Files waiting to go with a message. They upload as soon as they're picked. */
function useFiles(pathId: string) {
  const [list, setList] = useState<SupportAttachment[]>([]);
  const [busy, setBusy] = useState(false);
  return {
    list,
    busy,
    clear: () => setList([]),
    remove: (url: string) => setList((all) => all.filter((f) => f.url !== url)),
    add: async (picked: File[]) => {
      if (list.length + picked.length > MAX_FILES) return void toast.error(`Up to ${MAX_FILES} files in one message.`);
      setBusy(true);
      try {
        for (const file of picked) {
          const done = await uploadTicketAttachment(pathId, file);
          setList((all) => [...all, done]);
        }
      } catch (e) {
        toastError(e);
      } finally {
        setBusy(false);
      }
    },
  };
}

function AttachButton({ files, words }: { files: ReturnType<typeof useFiles>; words?: boolean }) {
  const picker = useRef<HTMLInputElement>(null);
  const pick = () => picker.current?.click();
  return (
    <>
      <input
        ref={picker}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          const picked = [...(e.target.files ?? [])];
          e.target.value = '';
          if (picked.length) void files.add(picked);
        }}
      />
      {words ? (
        <Btn look="outline" disabled={files.busy} onClick={pick}>
          <Paperclip className="h-4 w-4" aria-hidden /> {files.busy ? 'Adding…' : 'Add a screenshot or file'}
        </Btn>
      ) : (
        <IconBtn label={files.busy ? 'Adding files' : 'Add files'} disabled={files.busy} onClick={pick} className="h-10 w-10 md:h-10 md:w-10">
          <Paperclip className="h-4 w-4" aria-hidden />
        </IconBtn>
      )}
    </>
  );
}

function FileChips({ files, onRemove, className }: { files: SupportAttachment[]; onRemove?: (url: string) => void; className?: string }) {
  if (!files.length) return null;
  return (
    <ul className={cn('flex flex-wrap gap-1.5', className)}>
      {files.map((f) => (
        <li key={f.url} className="flex h-9 max-w-full items-center rounded-[7px] border border-[#dcdfe0] bg-white text-[12px] md:h-8">
          <a
            href={f.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-full min-w-0 items-center gap-1.5 rounded-[7px] px-2.5 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-[#121414]"
          >
            <FileText className="h-3.5 w-3.5 shrink-0 text-[#6c7272]" aria-hidden />
            <span className="max-w-[200px] truncate">{f.name}</span>
          </a>
          {onRemove && (
            <IconBtn label={`Remove ${f.name}`} onClick={() => onRemove(f.url)}>
              <X className="h-3.5 w-3.5" aria-hidden />
            </IconBtn>
          )}
        </li>
      ))}
    </ul>
  );
}
