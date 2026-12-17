import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation } from 'wouter';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useTRPC } from '../../lib/trpc';
import { supabase } from '../../lib/supabase';
import { getErrorMessage, toastError } from '../../lib/errors';
import { CodeInput } from '../../auth/desk/code-input';
import { StartArt } from '../../auth/desk/art';
import { starterApp } from '../../auth/desk/starter-app';
import { Actions, DeskAuthLayout, DeskLoading, FORM, Title } from '../../auth/desk/layout';
import {
  Field,
  LineButton,
  MIN_PASSWORD,
  Notice,
  PasswordField,
  SolidButton,
  TEXT_LINK,
  passwordStrength,
} from '../../auth/desk/fields';
import { usePassedEmail } from './desk-login';

function ResetFrame({ children }: { children: ReactNode }) {
  return (
    <DeskAuthLayout
      app={null}
      soft
      headline={['Back to your desk', 'in a minute.']}
      intro="Choose a new password and carry on where you left off."
      art={<StartArt app={starterApp()} />}
    >
      {children}
    </DeskAuthLayout>
  );
}

const BackToLogin = () => (
  <p className="text-[13px] leading-5 text-[#6c7272]">
    <Link href="/login" className={TEXT_LINK}>
      Back to log in
    </Link>
  </p>
);

/** /forgot-password: ask for the reset email. */
export function DeskForgotPage() {
  const trpc = useTRPC();
  const [email, setEmail] = useState(usePassedEmail());
  const request = useMutation(trpc.auth.requestPasswordReset.mutationOptions());

  function submit(e: FormEvent) {
    e.preventDefault();
    request.mutate({ email: email.trim() });
  }

  if (request.isSuccess) {
    return (
      <ResetFrame>
        <div className={FORM}>
          <Title
            sub={
              <>
                If <span className="break-all font-medium text-[#0a0a0a]">{email}</span> has a ProDesk account, a link
                to choose a new password is on its way. It can take a minute, and it may be in your spam folder.
              </>
            }
          >
            Check your inbox
          </Title>
          <Actions>
            <LineButton onClick={() => request.reset()}>Use a different email</LineButton>
            <BackToLogin />
          </Actions>
        </div>
      </ResetFrame>
    );
  }

  return (
    <ResetFrame>
      <form onSubmit={submit} className={FORM}>
        <Title sub="Enter your email and we’ll send you a link to choose a new one.">Reset your password</Title>
        <Field
          label="Email"
          type="email"
          name="email"
          required
          autoFocus
          autoComplete="email"
          autoCapitalize="none"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={request.isError ? getErrorMessage(request.error) : undefined}
          disabled={request.isPending}
        />
        <Actions>
          <SolidButton disabled={request.isPending || !email}>
            {request.isPending ? 'Sending…' : 'Send reset link'}
          </SolidButton>
          <BackToLogin />
        </Actions>
      </form>
    </ResetFrame>
  );
}

/** One field, not two: the eye shows what was typed. */
function NewPasswordForm({
  onSave,
  button,
}: {
  onSave: (password: string) => Promise<void>;
  button: string;
}) {
  const [password, setPassword] = useState('');
  const [left, setLeft] = useState(false);
  const [busy, setBusy] = useState(false);
  const short = password.length < MIN_PASSWORD;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (short || busy) return;
    setBusy(true);
    await onSave(password);
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className={FORM}>
      <Title sub="Choose something you don’t use anywhere else.">Set a new password</Title>
      <PasswordField
        label="New password"
        name="new-password"
        autoFocus
        autoComplete="new-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        onFocus={() => setLeft(false)}
        onBlur={() => setLeft(true)}
        strength={passwordStrength(password)}
        error={left && password && short ? `Use at least ${MIN_PASSWORD} characters.` : undefined}
        hint={short ? `At least ${MIN_PASSWORD} characters.` : undefined}
        disabled={busy}
      />
      <Actions>
        <SolidButton disabled={short || busy}>{busy ? 'Saving…' : button}</SolidButton>
        <BackToLogin />
      </Actions>
    </form>
  );
}

/** /auth/action: the emailed link lands here. */
export function DeskResetPage() {
  const [, navigate] = useLocation();
  const [phase, setPhase] = useState<'checking' | 'ready' | 'bad-link'>('checking');

  // The link carries a one-time token; redeeming it signs them in, which is what
  // lets the new password be saved. The token works once, so it must be redeemed
  // once: a second try (React's double effects in development) would fail.
  const redeemed = useRef(false);
  useEffect(() => {
    if (redeemed.current) return;
    redeemed.current = true;
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token_hash');
    async function redeem() {
      if (!token) {
        const { data } = await supabase.auth.getSession();
        setPhase(data.session ? 'ready' : 'bad-link');
        return;
      }
      const { error } = await supabase.auth.verifyOtp({ type: 'recovery', token_hash: token });
      setPhase(error ? 'bad-link' : 'ready');
    }
    void redeem();
  }, []);

  async function save(password: string) {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return toastError(error);
    toast.success('Password updated');
    navigate('/');
  }

  if (phase === 'checking') return <DeskLoading label="Checking your link" />;
  return (
    <ResetFrame>
      {phase === 'ready' ? (
        <NewPasswordForm onSave={save} button="Save password" />
      ) : (
        <div className={FORM}>
          <Title sub="Reset links work once and stop working after a while. Ask for a new one to carry on.">
            This link has expired
          </Title>
          <Actions>
            <Link
              href="/forgot-password"
              className="flex h-12 items-center justify-center rounded-[5px] bg-[#0a0a0a] text-[15px] font-medium text-white hover:opacity-85 lg:h-10 lg:text-[14px]"
            >
              Send a new link
            </Link>
            <BackToLogin />
          </Actions>
        </div>
      )}
    </ResetFrame>
  );
}

const MOVED_CODE_LENGTH = 4;

/**
 * /auth/reset-otp: people whose account came over from the old system have no
 * password yet. Logging in emails them a 4-digit code; they type it here and
 * choose a password.
 */
export function DeskMovedAccountPage() {
  const trpc = useTRPC();
  const [, navigate] = useLocation();
  const email = new URLSearchParams(window.location.search).get('email') ?? '';
  const [phase, setPhase] = useState<'code' | 'password'>('code');
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [wrongCount, setWrongCount] = useState(0);

  const sendAgain = useMutation(trpc.auth.startMigratedReset.mutationOptions());
  const verify = useMutation(trpc.auth.verifyMigratedOtp.mutationOptions());
  const complete = useMutation(trpc.auth.completeMigratedReset.mutationOptions());

  function backToCode(err: unknown) {
    setProblem(getErrorMessage(err, 'That code is wrong or has expired.'));
    setCode('');
    setWrongCount((n) => n + 1);
    setPhase('code');
  }

  async function check(value: string) {
    if (value.length !== MOVED_CODE_LENGTH || verify.isPending) return;
    setProblem(null);
    try {
      await verify.mutateAsync({ email, code: value });
      setPhase('password');
    } catch (err) {
      backToCode(err);
    }
  }

  async function save(password: string) {
    try {
      // The server checks the code again here, then saves the password.
      await complete.mutateAsync({ email, code, password });
    } catch (err) {
      if (/code|attempt/i.test(getErrorMessage(err))) backToCode(err);
      else toastError(err);
      return;
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    toast.success(error ? 'Password saved. Please log in.' : 'Password saved');
    navigate(error ? '/login' : '/');
  }

  async function resend() {
    setProblem(null);
    setCode('');
    try {
      await sendAgain.mutateAsync({ email });
      toast.success('A new code is on its way');
    } catch (err) {
      toastError(err);
    }
  }

  if (!email) {
    return (
      <ResetFrame>
        <div className={FORM}>
          <Title sub="Start from the log-in page, so we know which account is yours.">Something’s missing</Title>
          <BackToLogin />
        </div>
      </ResetFrame>
    );
  }

  return (
    <ResetFrame>
      {phase === 'password' ? (
        <NewPasswordForm onSave={save} button="Save and log in" />
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void check(code);
          }}
          className={FORM}
        >
          <Title
            sub={
              <>
                ProDesk has a new home, so you’ll choose a new password. We sent a 4-digit code to{' '}
                <span className="break-all font-medium text-[#0a0a0a]">{email}</span>.
              </>
            }
          >
            Enter your code
          </Title>
          {problem && (
            <Notice tone="error" title="That didn’t work">
              {problem}
            </Notice>
          )}
          <CodeInput
            length={MOVED_CODE_LENGTH}
            value={code}
            onChange={setCode}
            onComplete={(c) => void check(c)}
            wrongCount={wrongCount}
            disabled={verify.isPending}
          />
          <Actions>
            <SolidButton disabled={code.length !== MOVED_CODE_LENGTH || verify.isPending}>
              {verify.isPending ? 'Checking…' : 'Continue'}
            </SolidButton>
            <p className="text-[13px] leading-5 text-[#6c7272]">
              Didn’t get it?{' '}
              <button type="button" onClick={() => void resend()} disabled={sendAgain.isPending} className={TEXT_LINK}>
                Send a new code
              </button>
            </p>
            <BackToLogin />
          </Actions>
        </form>
      )}
    </ResetFrame>
  );
}
