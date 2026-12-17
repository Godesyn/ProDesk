/** Adding people: paste a list or bring a file, see what it would do and cost, then agree to it. */
import { useId, useMemo, useRef, useState } from 'react';
import { useLocation } from 'wouter';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { FileUp, X } from '@shared/components/icons';
import { toast } from 'sonner';
import { useDebounced } from '@shared/hooks/use-debounced';
import { dayMonth, plural } from '@shared/lib/desk-format';
import { toastError } from '@shared/lib/errors';
import { saveFile } from '@shared/lib/files';
import { useTRPC } from '@shared/lib/trpc';
import { cn, formatPrice } from '@shared/lib/utils';
import { LINK, Note, Row, Select } from '@shared/components/prodesk/page';
import { Btn, Modal } from '@shared/components/prodesk/ui';
import { useSigkitt } from '../sigkitt';
import { useSigkittInvalidate } from '../use-invalidate';
import { exampleFile, readFile, readPasted, type Imported } from './people-list';

const MOST = 200;

export function AddPeopleModal({ departmentId, start = '', onClose }: { departmentId?: string; start?: string; onClose: () => void }) {
  const trpc = useTRPC();
  const [, navigate] = useLocation();
  const { brand, departments, isAdmin, timeZone } = useSigkitt();
  const { afterTeamChange } = useSigkittInvalidate();
  const [people, setPeople] = useState<Imported[]>(() => readPasted(start));
  const [into, setInto] = useState(departmentId ?? departments[0]!.id);
  const [paying, setPaying] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const emails = useMemo(() => people.map((p) => p.email), [people]);
  const asked = useDebounced(emails, 350);
  const check = useQuery({
    ...trpc.sigkitt.people.check.queryOptions({ brandId: brand.id, departmentId: into, emails: asked.slice(0, MOST) }),
    enabled: asked.length > 0,
    placeholderData: keepPreviousData,
  });
  const settled = asked === emails && !!check.data && !check.isPlaceholderData;
  const verdicts = new Map(emails.length ? check.data?.people.map((v) => [v.email, v]) : []);
  const wrong = people.filter((p) => verdicts.get(p.email)?.state === 'invalid').length;
  const moving = people.filter((p) => verdicts.get(p.email)?.state === 'moves').length;
  const { newSeats = 0, each = null, currency = 'AUD', needsCard = false, dueToday = null, nextInvoiceOn = null, mayAdd = true } = (emails.length && check.data) || {};
  const costs = newSeats > 0 && !!each;
  const money = (n: number) => formatPrice(n, currency);

  const add = useMutation(
    trpc.sigkitt.people.add.mutationOptions({
      onSuccess: async ({ added, moved, waiting }) => {
        await afterTeamChange();
        onClose();
        if (waiting) {
          toast(`${plural(waiting, 'person is', 'people are')} saved. Add a card and their signatures go out.`);
          navigate('/billing');
        } else {
          toast.success(
            [added && `${plural(added, 'invite')} sent`, moved && `${plural(moved, 'person', 'people')} moved`].filter(Boolean).join(', ') || 'Everyone is here already',
          );
        }
      },
      onError: async (e) => {
        setPaying(false);
        toastError(e);
        await check.refetch();
      },
    }),
  );
  const send = () =>
    add.mutate({
      brandId: brand.id,
      departmentId: into,
      emails,
      agreedSeats: newSeats,
      details: people.filter((p) => Object.keys(p).length > 1 && verdicts.get(p.email)?.state === 'new'),
    });

  const put = (more: Imported[]) =>
    setPeople((now) => [...now, ...more.filter((p) => !now.some((n) => n.email === p.email))].slice(0, MOST));

  if (paying) {
    return (
      <Modal title={`Add ${plural(newSeats, 'seat')}?`} onClose={() => setPaying(false)} className="max-w-[420px]">
        <div className="p-5">
          <p className="text-[13.5px] leading-5 text-[#4b4f4f]">
            {people
              .filter((p) => verdicts.get(p.email)?.state === 'new')
              .slice(0, 4)
              .map((p) => p.fullName ?? p.email)
              .join(', ')}
            {newSeats > 4 && ` and ${newSeats - 4} more`}
          </p>
          <dl className="mt-3 divide-y divide-[#eceeee] rounded-[10px] border border-[#e2e4e5] px-4">
            <Row label={`${plural(newSeats, 'seat')} × ${money(each!)}`}>{money(newSeats * each!)} a month</Row>
            {dueToday !== null && nextInvoiceOn && <Row label={`Today, for the days until ${dayMonth(nextInvoiceOn, timeZone)}`}>about {money(dueToday)}</Row>}
          </dl>
          {needsCard && (
            <Note tone="blue" className="mt-3">
              There’s no card yet. We save these people, and their signatures go out once you add one.
            </Note>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <Btn look="outline" disabled={add.isPending} onClick={() => setPaying(false)}>
              Not now
            </Btn>
            <Btn look="app" disabled={add.isPending} onClick={send}>
              {add.isPending ? 'Adding…' : needsCard ? 'Save and add a card' : `Confirm · ${money(newSeats * each!)} a month`}
            </Btn>
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title="Add people to SigKitt" onClose={onClose} className="max-w-[500px]" focusFirst="textarea">
      <div className="p-5">
        <p className="mb-4 text-[13px] leading-5 text-[#5b6060]">Each person gets their own signature in the department you pick.</p>
        <Emails people={people} problem={(email) => verdicts.get(email)?.state === 'invalid'} onAdd={put} onRemove={(email) => setPeople((now) => now.filter((p) => p.email !== email))} />
        <FromFile
          onRead={(found, withoutEmail) => {
            put(found);
            setNote(withoutEmail ? `${plural(withoutEmail, 'line')} had no email address and ${withoutEmail === 1 ? 'was' : 'were'} left out.` : null);
          }}
        />
        {people.length >= MOST && <p className="mt-2 text-[12px] text-[#8a5200]">You can add {MOST} people at a time.</p>}
        {note && <p className="mt-2 text-[12px] text-[#8a5200]">{note}</p>}

        {departments.length > 1 && (
          <Select label="Department" className="mt-4" value={into} onChange={setInto} options={departments.map((d) => ({ id: d.id, name: d.name }))} />
        )}

        {people.length > 0 && (
          <ul className="mt-3 space-y-1 text-[12.5px] leading-[18px]" aria-live="polite">
            {people.map((p) => {
              const v = verdicts.get(p.email);
              if (v?.state === 'invalid') return <li key={p.email} className="text-[#b42318]">{v.problem}</li>;
              if (v?.state === 'moves') return <li key={p.email}>{v.name} is in {v.from} now. They move here and don’t use a new seat.</li>;
              if (v?.state === 'here') return <li key={p.email} className="text-[#6c7272]">{v.name} is already here.</li>;
              return null;
            })}
          </ul>
        )}

        {newSeats > 0 && (
          <p className="mt-4 rounded-[10px] bg-[#f5f6f6] px-3.5 py-3 text-[12.5px] leading-[18px]">
            <span className="font-semibold">
              {plural(newSeats, 'seat')}
              {each ? ` · +${money(newSeats * each)} a month` : each === 0 ? ' · free during the beta' : ''}
            </span>
            <br />
            They can only change their own signature. Admins look after designs and campaigns.
          </p>
        )}
        {!mayAdd && (
          <Note tone="amber" className="mt-3">
            Each new person adds to the bill, so only the owner or an admin can add them. Moving people who are already here is fine.
          </Note>
        )}
        <div className="mt-5 flex justify-end gap-2 max-md:flex-col-reverse">
          <Btn look="outline" className="max-md:h-11" onClick={onClose}>
            Cancel
          </Btn>
          <Btn
            look="app"
            className="max-md:h-11"
            disabled={!people.length || !settled || wrong > 0 || !mayAdd || (!newSeats && !moving) || add.isPending}
            onClick={() => (costs && isAdmin ? setPaying(true) : send())}
          >
            {add.isPending
              ? 'Adding…'
              : wrong
                ? `Fix ${plural(wrong, 'email')} to continue`
                : newSeats
                  ? `Send ${plural(newSeats, 'invite')}`
                  : moving
                    ? `Move ${plural(moving, 'person', 'people')} here`
                    : 'Send invites'}
          </Btn>
        </div>
      </div>
    </Modal>
  );
}

/** Addresses as chips. Enter, a comma or leaving the field turns what's typed into one. */
function Emails({ people, problem, onAdd, onRemove }: { people: Imported[]; problem: (email: string) => boolean; onAdd: (people: Imported[]) => void; onRemove: (email: string) => void }) {
  const id = useId();
  const [draft, setDraft] = useState('');
  const take = (text: string) => {
    onAdd(readPasted(text));
    setDraft('');
  };
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[12.5px] font-medium leading-4">
        Emails · paste a list
      </label>
      <div className="flex max-h-[180px] flex-wrap gap-1.5 overflow-y-auto rounded-[8px] border border-[#dcdfe0] bg-white p-2 focus-within:border-[var(--app)] focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,var(--app)_16%,transparent)]">
        {people.map((p) => (
          <span
            key={p.email}
            className={cn('inline-flex h-8 max-w-full items-center gap-1 rounded-full pl-3 pr-1 text-[12.5px]', problem(p.email) ? 'bg-[#fdecec] text-[#b42318]' : 'bg-[var(--app-pale)]')}
          >
            <span className="truncate">{p.email}</span>
            <button
              type="button"
              aria-label={`Remove ${p.email}`}
              onClick={() => onRemove(p.email)}
              className="grid h-6 w-6 shrink-0 place-items-center rounded-full outline-none hover:bg-black/5 focus-visible:ring-2 focus-visible:ring-[#121414]"
            >
              <X className="h-3 w-3" aria-hidden />
            </button>
          </span>
        ))}
        <textarea
          id={id}
          rows={people.length ? 1 : 2}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onPaste={(e) => {
            e.preventDefault();
            take(`${draft}${e.clipboardData.getData('text')}`);
          }}
          onKeyDown={(e) => {
            if (['Enter', ',', ';'].includes(e.key) && draft.trim()) {
              e.preventDefault();
              take(draft);
            }
          }}
          onBlur={() => draft.trim() && take(draft)}
          placeholder={people.length ? 'Add another…' : 'ava@harbourcafe.com.au, leo@harbourcafe.com.au'}
          autoCapitalize="none"
          spellCheck={false}
          className="min-w-[160px] flex-1 resize-none bg-transparent px-1.5 py-1.5 text-[16px] leading-5 outline-none placeholder:text-[#8a8f8f] md:text-[13.5px]"
        />
      </div>
    </div>
  );
}

function FromFile({ onRead }: { onRead: (people: Imported[], withoutEmail: number) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const read = async (file: File | undefined) => {
    if (!file) return;
    setProblem(null);
    try {
      const result = await readFile(file);
      if (!result) setProblem('We couldn’t find a column with email addresses. Call it “Email” and try again.');
      else if (!result.people.length) setProblem('There’s nobody in that file yet.');
      else onRead(result.people, result.withoutEmail);
    } catch {
      setProblem('We couldn’t read that file. Save it as Excel or CSV and try again.');
    }
  };
  return (
    <div className="mt-2">
      <p className="flex flex-wrap items-center gap-x-3 text-[12.5px] text-[#6c7272]">
        <button type="button" className={cn(LINK, 'inline-flex min-h-9 items-center gap-1.5')} onClick={() => input.current?.click()}>
          <FileUp className="h-4 w-4" aria-hidden /> Add from Excel or CSV
        </button>
        <button type="button" className={cn(LINK, 'min-h-9')} onClick={() => saveFile(exampleFile())}>
          Get an example file
        </button>
      </p>
      {problem && (
        <p role="alert" className="text-[12px] text-[#b42318]">
          {problem}
        </p>
      )}
      <input
        ref={input}
        type="file"
        accept=".csv,.tsv,.xlsx,.xls"
        className="hidden"
        onChange={(e) => {
          void read(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
    </div>
  );
}
