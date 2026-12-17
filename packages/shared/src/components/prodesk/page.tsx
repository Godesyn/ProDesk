/**
 * What the screens inside an app are made of. Each app sets its own colours in its
 * index.css: `--app` (buttons, edges), `--app-dark` (pressed), `--app-text` (links),
 * `--app-line` (charts) and `--app-pale` (tiles). Without them everything is black and grey.
 */
import { useId, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { Link } from 'wouter';
import { ChevronDown, ChevronRight, CircleAlert, CircleCheck, Info, Plus, Search, type LucideIcon } from '../icons';
import { cn } from '../../lib/utils';
import { CARD, Switch } from './ui';

/** The name of a screen, what it's for, and its main button. */
export function PageHead({
  title,
  sub,
  chip,
  children,
}: {
  title: ReactNode;
  sub?: ReactNode;
  chip?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="mb-5 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <div className="flex items-center gap-2.5">
          <h1 className="break-words text-[24px] font-semibold leading-8 tracking-[-0.02em] md:text-[28px] md:leading-9">{title}</h1>
          {chip}
        </div>
        {sub && <p className="mt-0.5 text-[13px] leading-5 text-[#6c7272]">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

/** Phone only: making a new one is always under the thumb. */
export function FloatingNew({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      aria-label={label}
      className="fixed bottom-5 right-4 z-20 grid h-14 w-14 place-items-center rounded-full bg-[var(--app,#121414)] text-white shadow-[0_8px_24px_rgba(16,40,52,.35)] outline-none focus-visible:ring-2 focus-visible:ring-[#121414] focus-visible:ring-offset-2 md:hidden"
    >
      <Plus className="h-6 w-6" aria-hidden />
    </Link>
  );
}

/** `label` is what it searches, and shows while it's empty. */
export function SearchBox({ label, value, onChange }: { label: string; value: string; onChange: (text: string) => void }) {
  return (
    <label className="flex h-11 min-w-[200px] flex-1 items-center gap-2 rounded-[8px] border border-[#dcdfe0] bg-white px-3 focus-within:border-[var(--app,#8a8f8f)] focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,var(--app,#8a8f8f)_16%,transparent)] md:h-9 md:max-w-[320px]">
      <Search className="h-4 w-4 shrink-0 text-[#8a8f8f]" aria-hidden />
      <input
        type="search"
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={label}
        className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-[#8a8f8f] md:text-[13px]"
      />
    </label>
  );
}

/** One number. */
export function Stat({ label, value, note, up, className }: {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  /** Colours the note as good news. */
  up?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('min-w-0 rounded-[10px] bg-[#ecedec] px-4 py-3.5', className)}>
      <p className="text-[12px] leading-4 text-[#4b4f4f]">{label}</p>
      <p className="mt-1.5 truncate text-[22px] font-semibold leading-7 tracking-[-0.01em]">{value}</p>
      <p className={cn('mt-0.5 min-h-4 truncate text-[12px] leading-4', up ? 'font-medium text-[#117a46]' : 'text-[#5b6060]')}>{note}</p>
    </div>
  );
}

/** A few choices side by side, one of them on. */
export function Pick<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  value: T;
  options: readonly { id: T; name: ReactNode }[];
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn('flex w-fit max-w-full overflow-x-auto rounded-[8px] bg-[#ecedec] p-1', className)}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn(
            'h-9 shrink-0 whitespace-nowrap rounded-[6px] px-3 text-[12.5px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-[#121414] md:h-7',
            value === o.id ? 'bg-white text-[#121414] shadow-[0_1px_2px_rgba(0,0,0,.12)]' : 'text-[#4b4f4f] hover:text-[#121414]',
          )}
        >
          {o.name}
        </button>
      ))}
    </div>
  );
}

const BOX = 'w-full rounded-[8px] border bg-white text-[16px] text-[#121414] outline-none placeholder:text-[#8a8f8f] disabled:bg-[#f5f6f6] has-[:disabled]:bg-[#f5f6f6] has-[:disabled]:text-[#6c7272] md:text-[13.5px]';
const boxLook = (bad: boolean) =>
  bad
    ? 'border-[#d92d20] focus-within:shadow-[0_0_0_3px_rgba(217,45,32,.12)]'
    : 'border-[#dcdfe0] focus-within:border-[var(--app,#8a8f8f)] focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,var(--app,#8a8f8f)_16%,transparent)]';

interface Labelled {
  label: string;
  /** Replaces the hint, in red. */
  error?: ReactNode;
  hint?: ReactNode;
  className?: string;
}

function Around({ id, label, error, hint, className, children }: Labelled & { id: string; children: ReactNode }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-[12.5px] font-medium leading-4">
        {label}
      </label>
      {children}
      {(error || hint) && (
        <p id={`${id}-note`} role={error ? 'alert' : undefined} className={cn('mt-1.5 text-[12px] leading-[17px]', error ? 'text-[#b42318]' : 'text-[#6c7272]')}>
          {error || hint}
        </p>
      )}
    </div>
  );
}

/** A line of text to fill in. `before` is a fixed start ("addey.com/"), `end` sits inside on the right. */
export function Text({
  label,
  error,
  hint,
  className,
  before,
  end,
  ...input
}: Labelled & { before?: string; end?: ReactNode } & Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'className'>) {
  const id = useId();
  return (
    <Around id={id} label={label} error={error} hint={hint} className={className}>
      <div className={cn(BOX, boxLook(!!error), 'flex h-11 items-center md:h-10')}>
        {before && (
          <span className="flex h-full shrink-0 items-center rounded-l-[7px] border-r border-[#e2e4e5] bg-[#f5f6f6] px-2.5 text-[13px] text-[#6c7272]">
            {before}
          </span>
        )}
        <input
          id={id}
          aria-invalid={!!error}
          aria-describedby={error || hint ? `${id}-note` : undefined}
          className="h-full min-w-0 flex-1 rounded-[8px] bg-transparent px-3 outline-none placeholder:text-[#8a8f8f]"
          {...input}
        />
        {end && <span className="flex shrink-0 items-center pr-2.5">{end}</span>}
      </div>
    </Around>
  );
}

export function LongText({
  label,
  error,
  hint,
  className,
  ...area
}: Labelled & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id' | 'className'>) {
  const id = useId();
  return (
    <Around id={id} label={label} error={error} hint={hint} className={className}>
      <textarea
        id={id}
        aria-invalid={!!error}
        aria-describedby={error || hint ? `${id}-note` : undefined}
        className={cn(BOX, boxLook(!!error), 'block resize-y px-3 py-2.5 leading-5')}
        {...area}
      />
    </Around>
  );
}

/** One choice out of a short list. */
export function Select<T extends string>({
  label,
  value,
  options,
  onChange,
  hint,
  className,
}: Labelled & { value: T; options: readonly { id: T; name: string }[]; onChange: (value: T) => void }) {
  const id = useId();
  return (
    <Around id={id} label={label} hint={hint} className={className}>
      <div className="relative">
        <select
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value as T)}
          className={cn(BOX, boxLook(false), 'h-11 appearance-none pl-3 pr-9 md:h-10')}
        >
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6c7272]" aria-hidden />
      </div>
    </Around>
  );
}

const TONES = {
  blue: { box: 'bg-[#eaf7fe] text-[#11506b]', icon: Info, mark: 'text-[#0e7ca8]' },
  green: { box: 'bg-[#e8f6ee] text-[#0f5c36]', icon: CircleCheck, mark: 'text-[#117a46]' },
  amber: { box: 'bg-[#fff7ec] text-[#7a3d06]', icon: CircleAlert, mark: 'text-[#b45309]' },
  red: { box: 'bg-[#fdecec] text-[#912018]', icon: CircleAlert, mark: 'text-[#d92d20]' },
};

/** A coloured box that says one thing, with an optional way to act on it. */
export function Note({
  tone = 'blue',
  title,
  children,
  action,
  className,
}: {
  tone?: keyof typeof TONES;
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const { box, icon: Icon, mark } = TONES[tone];
  return (
    <div
      role={tone === 'red' ? 'alert' : undefined}
      className={cn('flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[10px] px-3.5 py-3 text-[12.5px] leading-[18px]', box, className)}
    >
      <div className="flex min-w-[200px] flex-1 gap-2.5">
        <Icon aria-hidden className={cn('mt-px h-4 w-4 shrink-0', mark)} />
        <div className="min-w-0">
          {title && <p className="font-semibold">{title}</p>}
          {children}
        </div>
      </div>
      {action}
    </div>
  );
}

/** What a button inside a Note looks like. */
export const NOTE_LINK =
  'min-h-9 shrink-0 font-semibold underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-current md:min-h-0';

/** A name and its value on one line. */
export function Row({ label, children, strong }: { label: ReactNode; children: ReactNode; strong?: boolean }) {
  return (
    <div className={cn('flex items-start justify-between gap-4 py-2.5 text-[13px] leading-5', strong && 'font-semibold')}>
      <dt className={cn(!strong && 'text-[#5b6060]')}>{label}</dt>
      <dd className="min-w-0 break-words text-right font-medium">{children}</dd>
    </div>
  );
}

/** Words that are a link inside the app's own text. */
export const LINK = 'font-medium text-[var(--app-text,#121414)] underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-[#121414]';

/** A white card with a heading, on a settings screen. */
export function Section({ title, sub, aside, children, className }: { title: string; sub?: ReactNode; aside?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <section className={cn(CARD, 'p-5', className)}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[14px] font-semibold leading-5">{title}</h2>
          {sub && <p className="mt-0.5 text-[12.5px] leading-[18px] text-[#5b6060]">{sub}</p>}
        </div>
        {aside}
      </div>
      {children && <div className="mt-4">{children}</div>}
    </section>
  );
}

/** Something to switch on or off, named on the left. */
export function SwitchRow({ title, note, on, onChange }: { title: string; note?: ReactNode; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <div>
        <p className="text-[13.5px] font-medium leading-5">{title}</p>
        {note && <p className="text-[12.5px] leading-[18px] text-[#5b6060]">{note}</p>}
      </div>
      <Switch on={on} onChange={onChange} label={title} />
    </div>
  );
}

/** A row on the phone's "More" screen. */
export function MoreItem({ href, icon: Icon, name, value }: { href: string; icon?: LucideIcon; name: string; value?: ReactNode }) {
  return (
    <li>
      <Link
        href={href}
        className="flex min-h-[52px] items-center gap-3 px-4 py-2 outline-none active:bg-[#f5f6f6] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#121414]"
      >
        {Icon && <Icon className="h-[18px] w-[18px] shrink-0 text-[var(--app-line,#4b4f4f)]" strokeWidth={1.9} aria-hidden />}
        <span className="flex-1 text-[14px] font-medium">{name}</span>
        {value != null && <span className="text-[13px] text-[#6c7272]">{value}</span>}
        <ChevronRight className="h-4 w-4 shrink-0 text-[#9aa0a0]" aria-hidden />
      </Link>
    </li>
  );
}
