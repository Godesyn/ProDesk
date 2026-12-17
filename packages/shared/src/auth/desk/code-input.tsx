import { useEffect, useRef, type ClipboardEvent, type KeyboardEvent } from 'react';
import { cn } from '../../lib/utils';

/**
 * One box per digit. Typing moves on, Backspace moves back, and pasting (or a
 * phone's "from Messages" suggestion) fills every box at once.
 *
 * `wrongCount` goes up by one for each wrong code: the boxes turn red, shake,
 * and the first one takes focus, ready for another go.
 */
export function CodeInput({
  length,
  value,
  onChange,
  onComplete,
  wrongCount = 0,
  disabled,
}: {
  length: number;
  value: string;
  onChange: (code: string) => void;
  onComplete?: (code: string) => void;
  wrongCount?: number;
  disabled?: boolean;
}) {
  const row = useRef<HTMLDivElement>(null);
  const boxes = () => [...(row.current?.querySelectorAll('input') ?? [])];
  const focus = (i: number) => boxes()[Math.min(Math.max(i, 0), length - 1)]?.focus();
  const wrong = wrongCount > 0 && value === '';

  // On opening, and again once a check ends: the boxes are disabled meanwhile,
  // and a disabled field can't take focus.
  useEffect(() => {
    if (!disabled) focus(value.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disabled, wrongCount]);

  useEffect(() => {
    if (wrongCount === 0) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    row.current?.animate(
      [0, -7, 6, -5, 3, 0].map((x) => ({ transform: `translateX(${x}px)` })),
      { duration: 320, easing: 'ease-out' },
    );
  }, [wrongCount]);

  function set(code: string) {
    onChange(code);
    if (code.length === length) onComplete?.(code);
  }

  function typed(i: number, raw: string) {
    const digits = raw.replace(/\D/g, '');
    if (!digits) return;
    // Autofill drops the whole code into one box.
    if (digits.length >= length) return set(digits.slice(0, length));
    // A filled box gets its old digit and the new one; keep the new one.
    const digit = digits.length > 1 ? digits.replace(value[i] ?? '', '')[0] : digits;
    const at = Math.min(i, value.length);
    set((value.slice(0, at) + digit + value.slice(at + 1)).slice(0, length));
    focus(at + 1);
  }

  function key(i: number, e: KeyboardEvent) {
    if (e.key === 'Backspace') {
      e.preventDefault();
      const at = value[i] ? i : i - 1;
      if (at < 0) return;
      onChange(value.slice(0, at) + value.slice(at + 1));
      focus(at);
    } else if (e.key === 'ArrowLeft') {
      focus(i - 1);
    } else if (e.key === 'ArrowRight') {
      focus(i + 1);
    }
  }

  function paste(e: ClipboardEvent) {
    const digits = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length);
    if (!digits) return;
    e.preventDefault();
    set(digits);
    focus(digits.length);
  }

  return (
    <div ref={row} role="group" aria-label={`${length}-digit code`} className="flex justify-between gap-2">
      {Array.from({ length }, (_, i) => (
        <input
          key={i}
          value={value[i] ?? ''}
          onChange={(e) => typed(i, e.target.value)}
          onKeyDown={(e) => key(i, e)}
          onPaste={paste}
          onFocus={(e) => e.target.select()}
          disabled={disabled}
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          aria-label={`Digit ${i + 1}`}
          aria-invalid={wrong}
          className={cn(
            'h-[54px] min-w-0 max-w-16 flex-1 rounded-[6px] border bg-white text-center text-[22px] font-semibold outline-none transition-[border-color,box-shadow] disabled:opacity-50',
            wrong
              ? 'border-[#d92d20] bg-[#fef5f4] focus:shadow-[0_0_0_3px_rgba(217,45,32,.12)]'
              : 'border-[#e1e4e4] focus:border-[#8a8f8f] focus:shadow-[0_0_0_3px_rgba(10,10,10,.07)]',
          )}
        />
      ))}
    </div>
  );
}
