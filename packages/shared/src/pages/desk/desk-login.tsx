import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'wouter';
import { useHistoryState } from 'wouter/use-browser-location';
import { useMutation } from '@tanstack/react-query';
import { useTRPC } from '../../lib/trpc';
import { supabase } from '../../lib/supabase';
import { useCountdown } from '../../auth/desk/use-countdown';
import { StartArt } from '../../auth/desk/art';
import { starterApp } from '../../auth/desk/starter-app';
import { useTeamInvite } from '../../auth/desk/use-team-invite';
import { Actions, DeskAuthLayout, FORM, Title } from '../../auth/desk/layout';
import {
  Field,
  GoogleButton,
  LineButton,
  Notice,
  Or,
  PasswordField,
  SolidButton,
  TEXT_LINK,
} from '../../auth/desk/fields';

type Problem = { title: string; body: string };
const WRONG: Problem = {
  title: 'Email or password is incorrect',
  body: 'Check both and try again, or reset your password.',
};
const UNREACHABLE: Problem = {
  title: 'We couldn’t sign you in',
  body: 'Something went wrong on our side or with your connection. Please try again in a moment.',
};

/** The email another auth screen passed along (kept out of the URL). */
export function usePassedEmail(): string {
  return (useHistoryState() as { email?: string } | null)?.email ?? '';
}

export function DeskLoginPage() {
  const trpc = useTRPC();
  const [, navigate] = useLocation();
  const passed = usePassedEmail();
  const { invite } = useTeamInvite();
  const [email, setEmail] = useState(passed);
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState<Problem | null>(null);
  const [lockedUntil, setLockedUntil] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [wrongTries, setWrongTries] = useState(0);
  const locked = useCountdown(lockedUntil) > 0;

  const startMigratedReset = useMutation(trpc.auth.startMigratedReset.mutationOptions());
  const reportFailure = useMutation(trpc.auth.signInFailed.mutationOptions());

  // The pause is over: clear it, so the form comes back without a reload.
  useEffect(() => {
    if (lockedUntil && !locked && Date.now() >= lockedUntil) setLockedUntil(null);
  }, [lockedUntil, locked]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || locked) return;
    // Read the fields themselves: a browser can fill in a saved login without
    // telling React, so `email` and `password` may still be empty here.
    const typed = new FormData(e.currentTarget);
    const address = String(typed.get('email') ?? '').trim();
    const secret = String(typed.get('password') ?? '');
    setEmail(address);
    setBusy(true);
    setProblem(null);
    const { error } = await supabase.auth
      .signInWithPassword({ email: address, password: secret })
      .catch((err: unknown) => ({ error: err as { status?: number } }));
    if (!error) return; // signed in: the app takes over

    // Anything but "bad credentials" isn't the person's doing, so it must not
    // count as a wrong try.
    if (error.status !== 400) {
      setBusy(false);
      setProblem(UNREACHABLE);
      return;
    }
    // Accounts moved over from the old system have no password yet. The server
    // emails those a one-time code, and they choose a new password with it.
    const moved = await startMigratedReset.mutateAsync({ email: address }).catch(() => null);
    if (moved?.migrated) {
      navigate(`/auth/reset-otp?email=${encodeURIComponent(address)}`);
      return;
    }
    const failure = await reportFailure.mutateAsync({ email: address }).catch(() => null);
    setBusy(false);
    setPassword('');
    setWrongTries((n) => n + 1);
    if (failure?.lockedUntil) setLockedUntil(new Date(failure.lockedUntil).getTime());
    else setProblem(WRONG);
  }

  return (
    <DeskAuthLayout
      app={null}
      soft
      headline={['Good work starts', 'with a clear desk.']}
      intro="Your brand, your people and your tools in one place."
      art={<StartArt app={starterApp()} />}
    >
      <form onSubmit={submit} className={FORM}>
        <Title sub={invite?.seat ? `Log in to join ${invite.seat.team}.` : undefined}>Welcome back</Title>
        {locked && lockedUntil ? (
          <Notice tone="warning" title="Too many attempts">
            For your security, sign-in is paused for 15 minutes. You can reset your password now.
          </Notice>
        ) : (
          problem && (
            <Notice tone="error" title={problem.title}>
              {problem.body}
            </Notice>
          )
        )}
        <div className="flex flex-col gap-4">
          <Field
            label="Email"
            type="email"
            name="email"
            required
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            autoFocus={!passed}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={busy || locked}
          />
          <PasswordField
            key={wrongTries} // remounts after a wrong try, so it takes focus again
            label="Password"
            name="password"
            required
            autoComplete="current-password"
            autoFocus={!!passed || wrongTries > 0}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={busy || locked}
            aside={
              <Link href="/forgot-password" state={{ email }} className="font-medium underline underline-offset-2">
                Forgot?
              </Link>
            }
          />
        </div>
        <Actions className="max-lg:order-2">
          {locked && lockedUntil ? (
            <>
              <SolidButton disabled>
                Try again at{' '}
                {new Date(lockedUntil).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
              </SolidButton>
              <LineButton onClick={() => navigate('/forgot-password', { state: { email } })}>
                Reset password
              </LineButton>
            </>
          ) : (
            <SolidButton disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</SolidButton>
          )}
        </Actions>
        {/* On phones the main button sits at the bottom, so this goes above it. */}
        <div className="max-lg:order-1 max-lg:mt-5">
          <div className="max-lg:hidden">
            <Or />
          </div>
          <GoogleButton disabled={busy} />
        </div>
        <p className="mt-5 max-lg:order-3 text-[13px] leading-5 text-[#6c7272]">
          New to ProDesk?{' '}
          <Link href="/signup" className={TEXT_LINK}>
            Create an account
          </Link>
        </p>
      </form>
    </DeskAuthLayout>
  );
}
