import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'wouter';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTRPC } from '../../lib/trpc';
import { supabase } from '../../lib/supabase';
import { getErrorMessage } from '../../lib/errors';
import { captureBetaCode } from '../../beta/beta-code';
import { PRODESK_APPS } from '../../components/prodesk/app-tile';
import { starterApp, type StarterApp } from '../../auth/desk/starter-app';
import { useTeamInvite } from '../../auth/desk/use-team-invite';
import { StartArt } from '../../auth/desk/art';
import {
  Actions,
  DeskAuthLayout,
  DeskLoading,
  FORM,
  PRIVACY_URL,
  Steps,
  TERMS_URL,
  Title,
} from '../../auth/desk/layout';
import {
  Field,
  GoogleButton,
  LineButton,
  MIN_PASSWORD,
  Notice,
  Or,
  PasswordField,
  SolidButton,
  TEXT_LINK,
  passwordStrength,
} from '../../auth/desk/fields';

const PANEL: Record<StarterApp | 'any', { headline: string[]; intro: string }> = {
  addey: {
    headline: ['Print once.', 'Change it forever.'],
    intro:
      'QR codes and short links you can change after they are printed. Start with Addey — it lives inside your ProDesk workspace.',
  },
  sigkitt: {
    headline: ['Every email.', 'On brand.'],
    intro:
      'One signature design for your whole team. Start with SigKitt — it lives inside your ProDesk workspace.',
  },
  any: {
    headline: ['Good work starts', 'with a clear desk.'],
    intro: 'Your brand, your people and your tools in one place. Start with Addey or SigKitt.',
  },
};

const looksLikeEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
const isConflict = (err: unknown) =>
  (err as { data?: { code?: string } } | null)?.data?.code === 'CONFLICT';

/** Step 1: create the account. The 6-digit code screen follows on its own. */
export function DeskSignupPage() {
  const trpc = useTRPC();
  const [, navigate] = useLocation();
  const app = useMemo(() => starterApp(), []);
  const panel = PANEL[app ?? 'any'];

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailLeft, setEmailLeft] = useState(false);
  const [passwordLeft, setPasswordLeft] = useState(false);
  /** The address the server last said is taken. */
  const [takenEmail, setTakenEmail] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Asked to join a team: fill in the address the invite went to.
  const { loading: inviteLoading, invite, forget: forgetInvite } = useTeamInvite();
  const seat = invite?.seat;
  useEffect(() => {
    if (seat) setEmail(seat.email);
  }, [seat]);

  const checkEmail = useMutation(trpc.auth.emailTaken.mutationOptions());
  const signUp = useMutation(trpc.auth.signUp.mutationOptions());

  // Beta cohort from `?beta=<code>`: stored here so it survives the Google
  // round-trip, redeemed by AuthProvider when the account is first loaded.
  const betaCode = useMemo(() => captureBetaCode(), []);
  const betaVersion = useQuery({
    ...trpc.beta.versionByCode.queryOptions({ code: betaCode ?? '' }),
    enabled: !!betaCode,
    retry: false,
  }).data;
  const beta = betaVersion?.joinable ? betaVersion : null;

  const cleanEmail = email.trim().toLowerCase();
  const taken = !!takenEmail && takenEmail === cleanEmail;
  /** Invited, and already on ProDesk: no new password, just log in. */
  const known = !!seat && (seat.hasAccount || taken);
  const ready = looksLikeEmail(email) && !taken && password.length >= MIN_PASSWORD;

  async function leaveEmail() {
    setEmailLeft(true);
    if (!looksLikeEmail(email) || taken || seat) return;
    // A courtesy check: if it fails, "Create account" still catches it.
    const res = await checkEmail.mutateAsync({ email: cleanEmail }).catch(() => null);
    if (res?.taken) setTakenEmail(cleanEmail);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (known) return navigate('/login', { state: { email: cleanEmail } });
    if (!ready || busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await signUp.mutateAsync({ email: cleanEmail, password, verifyWith: 'code' });
      const { error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
      if (error) throw error;
      navigate('/'); // signed in: the app shows the code screen next
    } catch (err) {
      setBusy(false);
      if (isConflict(err)) setTakenEmail(cleanEmail);
      else setProblem(getErrorMessage(err, 'Please try again in a moment.'));
    }
  }

  const emailError = seat ? undefined : taken ? (
    <>
      An account already uses this email.{' '}
      <Link href="/login" state={{ email: cleanEmail }} className={TEXT_LINK}>
        Log in instead →
      </Link>
    </>
  ) : emailLeft && email && !looksLikeEmail(email) ? (
    'Enter a full email address, like you@business.com.'
  ) : undefined;

  if (inviteLoading) return <DeskLoading />;

  if (invite && !seat) {
    const who = invite.inviter ?? 'your team';
    return (
      <DeskAuthLayout app={app} headline={panel.headline} intro={panel.intro} art={<StartArt app={app} />}>
        <div className={FORM}>
          <Title sub={`Invites last 7 days and work once. Ask ${who} for a new invite, or log in if you’ve already joined.`}>
            This invite has expired
          </Title>
          <Actions>
            <SolidButton type="button" onClick={() => navigate('/login')}>
              Log in
            </SolidButton>
            <LineButton onClick={forgetInvite}>Create my own account</LineButton>
          </Actions>
        </div>
      </DeskAuthLayout>
    );
  }

  return (
    <DeskAuthLayout app={app} headline={panel.headline} intro={panel.intro} art={<StartArt app={app} />}>
      <form onSubmit={submit} className={FORM} noValidate>
        <Steps at={1} invited={!!seat} />
        <Title
          sub={
            seat ? (
              <>
                {invite.inviter ?? 'A teammate'} invited you
                {seat.role && ` as ${seat.role === 'Admin' ? 'an' : 'a'} ${seat.role}`}.
                {seat.apps.length > 0 && (
                  <>
                    <br />
                    You’ll get access to{' '}
                    {seat.apps.map((a) => `${PRODESK_APPS[a].name} · ${PRODESK_APPS[a].kind}`).join(' and ')}.
                  </>
                )}
              </>
            ) : app ? (
              <>
                You’re starting with{' '}
                <span className="font-medium text-[#0a0a0a]">
                  {PRODESK_APPS[app].name} · {PRODESK_APPS[app].kind}
                </span>
                . No card needed to build.
              </>
            ) : (
              'No card needed to build.'
            )
          }
        >
          {seat ? `Join ${seat.team}` : 'Create your account'}
        </Title>


        {/* Only for a code that can really be joined, so nobody is promised
            free access that sign-up won't give them. */}
        {beta && (
          <div className="mb-5 rounded-[6px] border border-[#cfe9d8] bg-[#f3fbf6] px-3.5 py-3 text-[13px] leading-[18px]">
            <p className="font-semibold text-[#0b7a4b]">{beta.label ?? `Beta ${beta.code}`} invitation</p>
            <p className="mt-0.5 text-[#4b4f4f]">
              {beta.description ?? 'Everything in ProDesk, free while the beta runs.'} Free for{' '}
              {beta.durationDays} days from today. We’ll email you the pricing before it ends.
            </p>
          </div>
        )}
        {problem && (
          <Notice tone="error" title="We couldn’t create your account">
            {problem}
          </Notice>
        )}

        <GoogleButton disabled={busy} />
        <Or />
        <div className="flex flex-col gap-4">
          <Field
            label="Work email"
            type="email"
            name="email"
            autoComplete="email"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onFocus={() => setEmailLeft(false)}
            onBlur={() => void leaveEmail()}
            error={emailError}
            placeholder="you@business.com"
            readOnly={!!seat}
            className={seat ? 'bg-[#f4f5f5] text-[#4b4f4f]' : undefined}
            disabled={busy}
          />
          {!known && (
            <PasswordField
              label={seat ? 'Create a password' : 'Password'}
              name="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onFocus={() => setPasswordLeft(false)}
              onBlur={() => setPasswordLeft(true)}
              strength={passwordStrength(password)}
              error={
                passwordLeft && password && password.length < MIN_PASSWORD
                  ? `Use at least ${MIN_PASSWORD} characters.`
                  : undefined
              }
              hint={password.length >= MIN_PASSWORD ? undefined : `At least ${MIN_PASSWORD} characters.`}
              disabled={busy}
            />
          )}
        </div>

        <Actions>
          <SolidButton disabled={busy || !(ready || known)}>
            {busy ? 'Creating your account…' : known ? 'Log in to join' : seat ? 'Accept & join' : 'Create account'}
          </SolidButton>
          <p className="text-[12.5px] leading-[19px] text-[#6c7272]">
            By continuing, you agree to the{' '}
            <a href={TERMS_URL} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
              Terms
            </a>{' '}
            and{' '}
            <a href={PRIVACY_URL} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
              Privacy Policy
            </a>
            .
            <br />
            {seat ? (
              <>
                Invite expires {new Date(seat.expiresAt).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })}. Not
                you?{' '}
                <Link href="/login" onClick={forgetInvite} className={TEXT_LINK}>
                  Log in with a different email
                </Link>
              </>
            ) : (
              <>
                Already have ProDesk?{' '}
                <Link href="/login" className={TEXT_LINK}>
                  Log in
                </Link>
              </>
            )}
          </p>
        </Actions>
      </form>
    </DeskAuthLayout>
  );
}
