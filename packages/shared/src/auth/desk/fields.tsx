import { useId, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';
import { CircleAlert, Eye, EyeOff } from '../../components/icons';
import { supabase } from '../../lib/supabase';
import { toastError } from '../../lib/errors';
import { cn } from '../../lib/utils';
import { GoogleMark } from '../auth-shell';

const INPUT = cn(
  'h-11 w-full rounded-[5px] border bg-white px-3.5 text-[16px] text-[#0a0a0a] outline-none transition-[border-color,box-shadow]',
  'placeholder:text-[#9aa0a0] disabled:bg-[#f4f5f5] disabled:text-[#8a8f8f] lg:h-10 lg:text-[14px]',
);
const INPUT_OK =
  'border-[#e1e4e4] focus:border-[#8a8f8f] focus:shadow-[0_0_0_3px_rgba(10,10,10,.07)]';
const INPUT_BAD = 'border-[#d92d20] focus:shadow-[0_0_0_3px_rgba(217,45,32,.12)]';

type FieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> & {
  label: string;
  /** Shown under the field in red; also marks the field as wrong. */
  error?: ReactNode;
  /** Shown under the field when there is no error. */
  hint?: ReactNode;
  /** Sits at the end of the label line ("Forgot?"). */
  aside?: ReactNode;
  /** Sits inside the field, at its right end. */
  end?: ReactNode;
};

export function Field({ label, error, hint, aside, end, className, ...input }: FieldProps) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between text-[13px] leading-5 text-[#4b4f4f]">
        <label htmlFor={id}>{label}</label>
        {aside}
      </div>
      <div className="relative">
        <input
          id={id}
          aria-invalid={!!error}
          aria-describedby={note ? `${id}-note` : undefined}
          className={cn(INPUT, error ? INPUT_BAD : INPUT_OK, className)}
          {...input}
        />
        {end && <div className="absolute inset-y-0 right-0 flex items-center pr-2">{end}</div>}
      </div>
      {note && (
        <p
          id={`${id}-note`}
          role={error ? 'alert' : undefined}
          className={cn('mt-1.5 text-[13px] leading-[18px]', error ? 'text-[#d92d20]' : 'text-[#6c7272]')}
        >
          {note}
        </p>
      )}
    </div>
  );
}

/** A password with a show/hide eye and, when choosing one, a strength word. */
export function PasswordField({
  strength,
  ...field
}: Omit<FieldProps, 'type' | 'end'> & { strength?: PasswordStrength | null }) {
  const [show, setShow] = useState(false);
  const Icon = show ? EyeOff : Eye;
  return (
    <Field
      {...field}
      type={show ? 'text' : 'password'}
      className={strength ? 'pr-[104px]' : 'pr-11'}
      end={
        <>
          {strength && (
            <span aria-live="polite" className="mr-1 text-[13px] font-medium" style={{ color: STRENGTH_COLOUR[strength] }}>
              {strength}
            </span>
          )}
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            disabled={field.disabled}
            aria-label={show ? 'Hide password' : 'Show password'}
            aria-pressed={show}
            className="grid h-9 w-9 place-items-center text-[#8a8f8f] hover:text-[#0a0a0a]"
          >
            <Icon className="h-4 w-4" />
          </button>
        </>
      }
    />
  );
}

export const MIN_PASSWORD = 8;
export type PasswordStrength = 'Weak' | 'Good' | 'Strong';
const STRENGTH_COLOUR: Record<PasswordStrength, string> = {
  Weak: '#b54708',
  Good: '#0b6e99',
  Strong: '#0b7a4b',
};

/** Below the minimum is always Weak; above it, length or variety earns Strong. */
export function passwordStrength(password: string): PasswordStrength | null {
  if (!password) return null;
  if (password.length < MIN_PASSWORD) return 'Weak';
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z\d]/].filter((re) => re.test(password)).length;
  if (new Set(password).size < 5) return 'Weak';
  return password.length >= 14 || (password.length >= 10 && kinds >= 3) ? 'Strong' : 'Good';
}

export function SolidButton({ className, type = 'submit', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={cn(
        'flex h-12 w-full items-center justify-center gap-2 rounded-[5px] bg-[#0a0a0a] px-4 text-[15px] font-medium text-white transition-opacity hover:opacity-85 disabled:pointer-events-none disabled:opacity-40 lg:h-10 lg:text-[14px]',
        className,
      )}
      {...props}
    />
  );
}

export function LineButton({ className, type = 'button', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={cn(
        'flex h-12 w-full items-center justify-center gap-2 rounded-[5px] border border-[#0a0a0a] bg-white px-4 text-[15px] font-medium transition-colors hover:bg-[#f4f5f5] disabled:pointer-events-none disabled:opacity-40 lg:h-10 lg:text-[14px]',
        className,
      )}
      {...props}
    />
  );
}

/** An underlined word inside a sentence. Tall enough to tap on a phone. */
export const TEXT_LINK =
  'font-medium text-[#0a0a0a] underline-offset-2 hover:underline disabled:pointer-events-none disabled:opacity-50';

export function GoogleButton({ disabled }: { disabled?: boolean }) {
  const [leaving, setLeaving] = useState(false);
  async function go() {
    setLeaving(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      // Come back to this origin, not Supabase's one configured "Site URL".
      options: { redirectTo: window.location.origin },
    });
    if (error) {
      setLeaving(false);
      toastError(error);
    }
  }
  return (
    <LineButton onClick={() => void go()} disabled={disabled || leaving}>
      <GoogleMark /> Continue with Google
    </LineButton>
  );
}

export function Or() {
  return <p className="my-3 text-center text-[12px] leading-5 text-[#8a8f8f]">or</p>;
}

/** A boxed message above a form: what went wrong and what to do about it. */
export function Notice({
  tone,
  title,
  children,
}: {
  tone: 'error' | 'warning';
  title: string;
  children: ReactNode;
}) {
  return (
    <div
      role="alert"
      className={cn(
        'mb-5 flex gap-2.5 rounded-[6px] border px-3.5 py-3 text-[13px] leading-[18px]',
        tone === 'error' ? 'border-[#f3c5c1] bg-[#fef5f4]' : 'border-[#f2d3b3] bg-[#fef8f1]',
      )}
    >
      <CircleAlert
        className="mt-px h-4 w-4 shrink-0"
        style={{ color: tone === 'error' ? '#d92d20' : '#b54708' }}
      />
      <div>
        <p className="font-semibold" style={{ color: tone === 'error' ? '#d92d20' : '#b54708' }}>
          {title}
        </p>
        <p className="mt-0.5 text-[#4b4f4f]">{children}</p>
      </div>
    </div>
  );
}
