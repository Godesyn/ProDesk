import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { CalendarPlus, Pencil, Plus, Trash2 } from '@shared/components/icons';
import { cn } from '@shared/lib/utils';
import { useConfirm } from '@shared/components/ui/confirm-dialog';
import { Btn, CARD, Chip, IconBtn, Modal } from '@shared/components/prodesk/ui';
import { makeRoom } from '@server/modules/short-links/campaign-schedule';
import { dayIn, wallClock } from '@server/modules/desk/time-zone';
import { useAddey } from '../addey';
import { bareUrl, dayMonth, dayTime, pageOf, toAddress } from '../format';
import { DestinationField, useDestination } from './link-fields';
import { LongText, Note, Pick, Text } from '@shared/components/prodesk/page';
import { COLOUR_NAMES, WINDOW_COLOURS, dated, isOn, isOver, undated, windowName, type Between, type Dated, type Schedule, type WindowDraft } from './schedule';
import { Timeline, stretchOf, type Bar } from '@shared/components/prodesk/timeline';

/** On a live campaign the window people see now has begun: only its end can move. */
const isShowing = (w: WindowDraft, live: boolean) => live && !!w.was && isOn(w.was);

export const barsOf = (windows: readonly Dated[]): Bar[] =>
  windows.map((w) => {
    const url = toAddress(w.url);
    return { id: w.key, label: windowName(w) + (url ? ` → ${pageOf(url)}` : ''), color: w.color, startsAt: w.startsAt, endsAt: w.endsAt };
  });

export function fallbackLabel({ mode, url }: Between): string {
  const address = toAddress(url);
  return mode === 'text' ? 'Fallback · a message' : address ? `Fallback → ${pageOf(address)}` : 'Fallback';
}

/**
 * The windows and what shows between them. `live` is a campaign people are
 * scanning right now, where what has already happened can't change.
 */
export function ScheduleEditor({
  value,
  onChange,
  live = false,
}: {
  value: Schedule;
  onChange: (schedule: Schedule) => void;
  live?: boolean;
}) {
  const { timeZone } = useAddey();
  const confirm = useConfirm();
  const [editing, setEditing] = useState<WindowDraft | 'new' | null>(null);
  const windows = dated(value.windows, timeZone);
  const setBetween = (part: Partial<Between>) => onChange({ ...value, between: { ...value.between, ...part } });
  const remove = async (w: Dated) => {
    const sure =
      !isShowing(w, live) ||
      (await confirm({
        title: `Remove “${windowName(w)}”?`,
        description: 'It’s showing right now. Once you save, people who scan get what you set under “When nothing is scheduled”.',
        confirmLabel: 'Remove',
        cancelLabel: 'Keep it',
        destructive: true,
      }));
    if (sure) onChange({ ...value, windows: value.windows.filter((x) => x.key !== w.key) });
  };

  return (
    <div className="space-y-5">
      <section aria-label="Windows">
        <h2 className="mb-2.5 text-[15px] font-semibold">Windows</h2>
        {windows.length === 0 ? (
          <div className={cn(CARD, 'flex flex-col items-center px-5 py-9 text-center')}>
            <CalendarPlus className="h-6 w-6 text-[#2fbdf5]" aria-hidden />
            <p className="mt-3 text-[14.5px] font-semibold">Add your first window</p>
            <p className="mt-1 max-w-[320px] text-[13px] leading-[19px] text-[#6c7272]">
              Pick a page and the dates it should show. In between, people see your fallback.
            </p>
            <Btn look="app" className="mt-4" onClick={() => setEditing('new')}>
              Add window
            </Btn>
          </div>
        ) : (
          <>
            <ul className="space-y-2">
              {windows.map((w) => (
                <li key={w.key} className={cn(CARD, 'flex items-center gap-3 p-3 pl-0')}>
                  <span aria-hidden className="h-10 w-1.5 shrink-0 rounded-r-full" style={{ background: w.color }} />
                  <div className={cn('min-w-0 flex-1', isOver(w) && 'opacity-60')}>
                    <p className="flex items-center gap-2 text-[13.5px] font-semibold leading-5">
                      <span className="truncate">{windowName(w)}</span>
                      {isShowing(w, live) && <Chip tone="green">Live now</Chip>}
                      {isOver(w) && <Chip>Over</Chip>}
                    </p>
                    <p className="text-[12.5px] leading-[18px] text-[#4b4f4f]">
                      {dayTime(w.startsAt, timeZone)} – {dayTime(w.endsAt, timeZone)}
                    </p>
                    <p className="truncate text-[12.5px] leading-[18px] text-[#6c7272]">→ {bareUrl(w.url)}</p>
                    {isShowing(w, live) && (
                      <p className="text-[12px] leading-[17px] text-[#0f5c36]">Only the end date can change while it’s live.</p>
                    )}
                  </div>
                  {!(live && isOver(w)) && (
                    <IconBtn label={`Change ${windowName(w)}`} onClick={() => setEditing(w)}>
                      <Pencil className="h-3.5 w-3.5" />
                    </IconBtn>
                  )}
                  <IconBtn
                    label={`Remove ${windowName(w)}`}
                    className="text-[#b42318]"
                    onClick={() => void remove(w)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </IconBtn>
                </li>
              ))}
            </ul>
            <Btn look="outline" className="mt-2.5" onClick={() => setEditing('new')}>
              <Plus className="h-4 w-4" aria-hidden /> Add window
            </Btn>
          </>
        )}
      </section>

      <section aria-label="When nothing is scheduled" className={cn(CARD, 'p-4')}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[13.5px] font-semibold">When nothing is scheduled</h2>
          <Pick
            label="What to show"
            value={value.between.mode}
            onChange={(mode) => setBetween({ mode })}
            options={[
              { id: 'url', name: 'Go to a page' },
              { id: 'text', name: 'Show a message' },
            ]}
          />
        </div>
        {value.between.mode === 'url' ? (
          <FallbackPage value={value.between.url} onChange={(url) => setBetween({ url })} />
        ) : (
          <LongText
            label="Message"
            rows={3}
            maxLength={500}
            value={value.between.text}
            onChange={(e) => setBetween({ text: e.target.value })}
            placeholder="No offers right now. Check back soon!"
            hint="People see this on a plain page instead of being sent somewhere."
          />
        )}
      </section>
      <p className="text-[12px] text-[#6c7272]">Times are in {timeZone.replace(/_/g, ' ')}, your brand’s time zone.</p>

      {editing && (
        <WindowModal
          start={editing === 'new' ? null : editing}
          schedule={value}
          live={live}
          onClose={() => setEditing(null)}
          onSave={(all) => {
            onChange({ ...value, windows: all });
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

function FallbackPage({ value, onChange }: { value: string; onChange: (url: string) => void }) {
  const destination = useDestination(value);
  return <DestinationField label="Page" hint="Where the code goes outside your windows." value={value} onChange={onChange} destination={destination} />;
}

/** A window that starts when the last one ends, or tomorrow, and runs a month. */
function nextWindow(windows: readonly Dated[], timeZone: string): WindowDraft {
  const last = windows.at(-1);
  const tomorrow = `${dayIn(timeZone, new Date(Date.now() + 86_400_000))}T09:00`;
  const starts = last && last.endsAt > new Date() ? last.ends : tomorrow;
  const ends = new Date(Date.parse(`${starts}:00Z`) + 30 * 86_400_000).toISOString().slice(0, 16);
  const used = new Set<string>(windows.map((w) => w.color));
  return {
    key: crypto.randomUUID(),
    label: '',
    color: WINDOW_COLOURS.find((c) => !used.has(c)) ?? WINDOW_COLOURS[windows.length % WINDOW_COLOURS.length]!,
    url: '',
    starts,
    ends,
  };
}

function WindowModal({
  start,
  schedule,
  live,
  onClose,
  onSave,
}: {
  start: WindowDraft | null;
  schedule: Schedule;
  live: boolean;
  onClose: () => void;
  onSave: (windows: WindowDraft[]) => void;
}) {
  const { timeZone } = useAddey();
  const others = dated(schedule.windows.filter((w) => w.key !== start?.key), timeZone);
  const [w, setW] = useState<WindowDraft>(() => start ?? nextWindow(others, timeZone));
  const [choice, setChoice] = useState<'wins' | 'waits'>('wins');
  const [tried, setTried] = useState(false);
  const set = (part: Partial<WindowDraft>) => setW((x) => ({ ...x, ...part }));
  const destination = useDestination(w.url);

  const now = new Date();
  const [me] = dated([w], timeZone);
  /** Already showing to people: the page and the start are history. */
  const running = !!start && isShowing(start, live);
  const dates = !me
    ? 'Pick a start and an end.'
    : me.endsAt <= me.startsAt
      ? 'It has to end after it starts.'
      : me.endsAt <= now
        ? 'That’s already over. Pick an end in the future.'
        : null;

  const crash = me && !dates && others.some((o) => me.startsAt < o.endsAt && o.startsAt < me.endsAt);
  const room = crash ? makeRoom(me, others) : null;
  // What people have already seen can't be moved, only cut short from here on.
  const rewrites = (o: Dated, i: number) =>
    (o.startsAt > others[i]!.startsAt && others[i]!.startsAt <= now) || (o.endsAt < others[i]!.endsAt && o.endsAt <= now);
  const wins = room?.wins && !(live && room.wins.some(rewrites)) ? room.wins : null;
  const waits = running ? null : (room?.waits ?? null);
  const picked = choice === 'wins' && wins ? 'wins' : waits ? 'waits' : wins ? 'wins' : null;
  const stuck = crash && !picked;

  const after: Dated[] = !me || dates ? others : picked === 'wins' ? [...wins!, me] : picked === 'waits' ? [...others, waits!] : [...others, me];
  const ready = !!me && !dates && !stuck && !!destination.url && destination.state !== 'checking' && !!w.label.trim();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (ready) onSave(after.map((x) => undated(x, timeZone)).map((x) => ({ ...x, url: toAddress(x.url) ?? x.url })));
  };

  return (
    <Modal title={start ? 'Change window' : 'Add window'} focusFirst="input" onClose={onClose} className="max-w-[520px]">
      <form onSubmit={submit} noValidate className="space-y-4 p-5">
        <p className="text-[13px] leading-[19px] text-[#5b6060]">
          {running
            ? `Showing since ${dayTime(start.was!.startsAt, timeZone)}. Only its name, colour and end can change while it’s live.`
            : 'Choose when this window runs and where the QR sends people.'}
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
          <Text
            label="Window name"
            value={w.label}
            maxLength={60}
            onChange={(e) => set({ label: e.target.value })}
            placeholder="Summer sale"
            error={tried && !w.label.trim() ? 'Give it a name.' : undefined}
          />
          <div role="group" aria-label="Colour">
            <p className="mb-1.5 text-[12.5px] font-medium leading-4">Colour</p>
            <div className="flex">
              {WINDOW_COLOURS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={COLOUR_NAMES[c]}
                  title={COLOUR_NAMES[c]}
                  aria-pressed={w.color === c}
                  onClick={() => set({ color: c })}
                  className="grid h-10 w-9 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[#121414] md:w-7"
                >
                  <span className={cn('h-5 w-5 rounded-full', w.color === c && 'ring-2 ring-[#121414] ring-offset-2')} style={{ background: c }} />
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <When label="Starts" value={w.starts} disabled={running} onChange={(starts) => set({ starts })} />
          <When label="Ends" value={w.ends} min={running ? wallClock(timeZone, now) : w.starts} onChange={(ends) => set({ ends })} />
        </div>
        {dates && (
          <p role="alert" className="text-[12.5px] text-[#b42318]">
            {dates}
          </p>
        )}
        {running ? (
          <p className="truncate rounded-[8px] bg-[#f5f6f6] px-3 py-2.5 text-[13px]">→ {bareUrl(w.url)}</p>
        ) : (
          <DestinationField label="Send people to" hint="" value={w.url} onChange={(url) => set({ url })} destination={destination} />
        )}

        {crash ? (
          <Clash me={me} others={others} wins={wins} waits={waits} picked={picked} onPick={setChoice} />
        ) : (
          me && !dates && <Fits me={me} others={others} />
        )}

        {after.length > 0 && (
          <Timeline
            timeZone={timeZone}
            stretch={stretchOf(after)}
            rows={[{ id: 'preview', bars: barsOf(after), fallback: fallbackLabel(schedule.between) }]}
            className="rounded-[10px] bg-[#f5f6f6] p-3"
          />
        )}

        <div className="flex justify-end gap-2 max-md:flex-col-reverse">
          <Btn look="outline" className="max-md:h-11" onClick={onClose}>
            Cancel
          </Btn>
          <Btn type="submit" look="app" className="max-md:h-11" disabled={!!dates || !!stuck || !destination.url || destination.state === 'checking'}>
            {destination.state === 'broken' && !running ? 'Use it anyway' : start ? 'Save window' : 'Add window'}
          </Btn>
        </div>
      </form>
    </Modal>
  );
}

function When({ label, ...input }: { label: string; value: string; min?: string; disabled?: boolean; onChange: (wall: string) => void }) {
  const { onChange, ...rest } = input;
  return <Text label={label} type="datetime-local" {...rest} onChange={(e) => onChange(e.target.value.slice(0, 16))} />;
}

/** Nothing in the way. Says what comes right before, or that there's a gap. */
function Fits({ me, others }: { me: Dated; others: Dated[] }) {
  const { timeZone } = useAddey();
  const before = others.filter((o) => o.endsAt <= me.startsAt).at(-1);
  if (!before) return null;
  const touching = before.endsAt.getTime() === me.startsAt.getTime();
  return (
    <Note tone={touching ? 'green' : 'blue'}>
      {touching
        ? `Starts right after ${windowName(before)} ends. No gaps or overlaps.`
        : `From ${dayTime(before.endsAt, timeZone)} to ${dayTime(me.startsAt, timeZone)} nothing is scheduled, so people see your fallback.`}
    </Note>
  );
}

function Clash({
  me,
  others,
  wins,
  waits,
  picked,
  onPick,
}: {
  me: Dated;
  others: Dated[];
  wins: Dated[] | null;
  waits: Dated | null;
  picked: 'wins' | 'waits' | null;
  onPick: (choice: 'wins' | 'waits') => void;
}) {
  const { timeZone } = useAddey();
  const group = useId();
  const day = (at: Date) => dayMonth(at, timeZone);
  const hit = others.find((o) => me.startsAt < o.endsAt && o.startsAt < me.endsAt)!;
  const from = me.startsAt > hit.startsAt ? me.startsAt : hit.startsAt;
  const to = me.endsAt < hit.endsAt ? me.endsAt : hit.endsAt;
  const moved = wins?.flatMap((o, i) =>
    o.endsAt < others[i]!.endsAt ? [`end ${windowName(o)} early`] : o.startsAt > others[i]!.startsAt ? [`start ${windowName(o)} on ${day(o.startsAt)}`] : [],
  );

  return (
    <div className="rounded-[10px] bg-[#fff7ec] p-3.5 text-[12.5px] leading-[18px] text-[#7a3d06]">
      <p className="font-semibold">
        {windowName(me)} overlaps {windowName(hit)} ({day(from)} – {day(to)})
      </p>
      <p>
        {picked
          ? 'A code can only point to one page at a time. Which one should people see?'
          : 'A code can only point to one page at a time. Change the dates so they don’t overlap.'}
      </p>
      {picked && (
        <div className="mt-2 space-y-1" role="radiogroup" aria-label="Which page wins">
          {wins && (
            <Choice name={group} checked={picked === 'wins'} onPick={() => onPick('wins')}>
              Start {windowName(me)} on {day(me.startsAt)} <span className="text-[#8a5a2b]">({moved!.join(', ')})</span>
            </Choice>
          )}
          {waits && (
            <Choice name={group} checked={picked === 'waits'} onPick={() => onPick('waits')}>
              {waits.startsAt > me.startsAt ? `Start ${windowName(me)} on ${day(waits.startsAt)} instead` : `End ${windowName(me)} on ${day(waits.endsAt)} instead`}
            </Choice>
          )}
        </div>
      )}
    </div>
  );
}

function Choice({ name, checked, onPick, children }: { name: string; checked: boolean; onPick: () => void; children: ReactNode }) {
  return (
    <label className="flex min-h-9 cursor-pointer items-center gap-2 text-[#121414] md:min-h-7">
      <input type="radio" name={name} checked={checked} onChange={onPick} className="h-4 w-4 shrink-0 accent-[#0e8fc7]" />
      <span>{children}</span>
    </label>
  );
}
