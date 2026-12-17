import { forwardRef, useEffect, useRef, type ButtonHTMLAttributes, type ReactNode, type RefObject } from 'react';
import { Check, X } from '../icons';
import { cn } from '../../lib/utils';
import { Dialog, DialogClose, DialogContent, DialogTitle } from '../ui/dialog';

/** The new ProDesk screens' typeface, set on their outermost element. */
export const DESK_FONT = "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif";

/** White card on the grey canvas. */
export const CARD = 'rounded-[12px] border border-[#e2e4e5] bg-white';

/** Small grey capitals above a group. */
export const EYEBROW = 'text-[10px] font-medium uppercase tracking-[0.08em] text-[#6c7272]';

const BUTTON = {
  primary: 'bg-[#121414] text-white hover:bg-[#2b2f2f]',
  outline: 'border border-[#dcdfe0] bg-white text-[#121414] hover:bg-[#f5f6f6]',
  ghost: 'text-[#121414] hover:bg-[#eceeee]',
  /** The main button inside an app, in that app's colour (see page.tsx). */
  app: 'bg-[var(--app,#121414)] text-white hover:bg-[var(--app-dark,#2b2f2f)]',
  danger: 'border border-[#f3c6c2] bg-white text-[#b42318] hover:bg-[#fef3f2]',
};

/** The classes of a button, for links that look like one. */
export function buttonClass(look: keyof typeof BUTTON = 'primary', className?: string) {
  return cn(
    'inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-[6px] px-3.5 text-[13px] font-medium transition-colors md:h-9',
    'outline-none focus-visible:ring-2 focus-visible:ring-[#121414] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50',
    BUTTON[look],
    className,
  );
}

export function Btn({
  look,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { look?: keyof typeof BUTTON }) {
  return <button type="button" className={buttonClass(look, className)} {...props} />;
}

/** Square icon-only button. `label` is what it's called. Takes a ref, so a menu can open from it. */
export const IconBtn = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { label: string }>(function IconBtn(
  { label, className, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        'grid h-9 w-9 shrink-0 place-items-center rounded-[6px] text-[#4b4f4f] outline-none transition-colors hover:bg-[#eceeee] focus-visible:ring-2 focus-visible:ring-[#121414] md:h-7 md:w-7',
        className,
      )}
      {...props}
    />
  );
});

/** The glow under the Strategist's ball: cyan in ProDesk and Addey, violet in SigKitt. */
const ORB_GLOW = { prodesk: '#22c3f6', sigkitt: '#aa8cd4' } as const;

/**
 * The Strategist's silver ball, as Figma draws it: an angled metal gradient,
 * a thin white rim and a soft glow. Size it with `className`; the rim and glow
 * follow the size.
 */
export function Orb({ className, tone = 'prodesk' }: { className?: string; tone?: keyof typeof ORB_GLOW }) {
  return (
    <span aria-hidden className={cn('inline-block shrink-0 rounded-full [container-type:size]', className)}>
      <span
        className="block h-full w-full rounded-full"
        style={{
          background:
            'conic-gradient(from 90deg, #f4f4f4 0deg, #595b5b 50.4deg, #e0e0e0 100.8deg, #f9f9f9 169.2deg, #a0a3a3 234deg, #f4f4f4 295.2deg, #f4f4f4 360deg)',
          boxShadow: `inset 0 0 0 3.6cqw #fff, 0 0 28cqw ${ORB_GLOW[tone]}`,
        }}
      />
    </span>
  );
}

/** "Harbour Café" → "HC". */
export const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => [...w][0]?.toUpperCase() ?? '')
    .join('') || '?';

/** Round photo, or initials when there isn't one. */
export function Face({ src, initials, className }: { src?: string | null; initials: string; className?: string }) {
  return (
    <span
      className={cn(
        'grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-full bg-[#5e4ab8] text-[11px] font-semibold text-white',
        className,
      )}
    >
      {src ? <img src={src} alt="" className="h-full w-full object-cover" /> : initials}
    </span>
  );
}

/** A brand's square: its logo, or its initials on its colour. */
export function BrandTile({
  brand,
  className,
}: {
  brand: { mono: string; colour: string; logo?: string };
  className?: string;
}) {
  return (
    <span
      className={cn(
        'grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-[7px] text-[11px] font-semibold text-white',
        className,
      )}
      style={{ background: brand.logo ? '#fff' : brand.colour }}
    >
      {brand.logo ? <img src={brand.logo} alt="" className="h-full w-full object-contain" /> : brand.mono}
    </span>
  );
}

export function Chip({ children, tone = 'grey' }: { children: ReactNode; tone?: 'grey' | 'green' | 'blue' | 'amber' | 'red' }) {
  return (
    <span
      className={cn(
        'inline-flex h-5 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 text-[10.5px] font-medium',
        tone === 'grey' && 'bg-[#eef0f0] text-[#4b4f4f]',
        tone === 'green' && 'bg-[#e4f5ec] text-[#117a46]',
        tone === 'blue' && 'bg-[#e3f4fd] text-[#0b6a97]',
        tone === 'amber' && 'bg-[#fdf1dc] text-[#8a5200]',
        tone === 'red' && 'bg-[#fdecec] text-[#b42318]',
      )}
    >
      {children}
    </span>
  );
}

export function Tick({ done, className }: { done: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid h-4 w-4 shrink-0 place-items-center rounded-full',
        done ? 'bg-[#121414] text-white' : 'border border-[#c3c8c9]',
        className,
      )}
    >
      {done && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
    </span>
  );
}

/** On or off, straight away. `label` says what it switches. */
export function Switch({
  on,
  onChange,
  label,
  className,
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onChange'> & { on: boolean; onChange: (on: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={cn(
        'grid h-9 w-12 shrink-0 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[#121414] disabled:opacity-60',
        className,
      )}
      {...props}
    >
      <span className={cn('flex h-5 w-9 items-center rounded-full p-0.5 transition-colors', on ? 'bg-[#121414]' : 'bg-[#c3c8c9]')}>
        <span className={cn('h-4 w-4 rounded-full bg-white transition-transform', on && 'translate-x-4')} />
      </span>
    </button>
  );
}

/**
 * Centred window on a computer, sheet from the bottom on a phone. Focus, Escape,
 * the dimmed page and scroll lock come from the shared dialog.
 */
export function Modal({
  title,
  onClose,
  children,
  className,
  bare,
  focusFirst,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  /** No visible title bar: the content draws its own. `title` still names it. */
  bare?: boolean;
  /** Selector of what to focus on opening, when it isn't the first control. */
  focusFirst?: string;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        hideClose
        aria-describedby={undefined}
        onOpenAutoFocus={(e) => {
          const box = e.currentTarget as HTMLElement;
          const target = focusFirst ? box.querySelector<HTMLElement>(focusFirst) : null;
          if (target) {
            e.preventDefault();
            target.focus();
          }
          // A menu that opened this hands focus back to its own button as it closes.
          setTimeout(() => {
            if (!box.contains(document.activeElement)) (target ?? box).focus();
          });
        }}
        style={{ fontFamily: DESK_FONT }}
        className={cn(
          'flex max-h-[88dvh] flex-col gap-0 overflow-hidden rounded-[14px] border-[#e2e4e5] bg-white p-0 text-[#121414] shadow-[0_24px_70px_rgba(0,0,0,.22)] sm:p-0',
          'max-md:inset-x-0 max-md:bottom-0 max-md:left-0 max-md:top-auto max-md:w-full max-md:max-w-none max-md:translate-x-0 max-md:translate-y-0 max-md:rounded-b-none',
          className,
        )}
      >
        {bare ? (
          <DialogTitle className="sr-only">{title}</DialogTitle>
        ) : (
          <div className="flex h-12 shrink-0 items-center justify-between border-b border-[#eceeee] pl-5 pr-3">
            <DialogTitle className="text-[14px] font-semibold">{title}</DialogTitle>
            <DialogClose asChild>
              <IconBtn label="Close">
                <X className="h-4 w-4" />
              </IconBtn>
            </DialogClose>
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </DialogContent>
    </Dialog>
  );
}

/** Close a popover on Escape or a press outside it (and outside its button). */
export function useDismiss(refs: RefObject<HTMLElement | null>[], onClose: () => void) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const onPointer = (e: PointerEvent) => {
      if (!refs.some((r) => r.current?.contains(e.target as Node))) close.current();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current();
    };
    // A press inside an app window lands in its frame and never reaches us; what
    // we do see is this page losing focus to the frame.
    const onBlur = () => setTimeout(() => document.activeElement?.tagName === 'IFRAME' && close.current());
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
      removeEventListener('blur', onBlur);
    };
    // The refs are stable objects; only their contents change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
/** "⌘K" on a Mac, "Ctrl K" elsewhere. */
export const shortcut = (key: string) => (IS_MAC ? `⌘${key}` : `Ctrl ${key}`);

/** "2h ago", "Yesterday", "12 Nov". */
export function ago(date: Date, now = new Date()): string {
  const mins = Math.floor((now.getTime() - date.getTime()) / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });
}

/** A settings tab's heading. The gap on its right is the window's close button. */
export function TabHeading({ title, sub, action }: { title: string; sub?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3 md:pr-9">
      <div>
        <h2 className="text-[17px] font-semibold leading-6 max-md:sr-only">{title}</h2>
        {sub && <p className="text-[12.5px] leading-[18px] text-[#6c7272]">{sub}</p>}
      </div>
      {action}
    </div>
  );
}
