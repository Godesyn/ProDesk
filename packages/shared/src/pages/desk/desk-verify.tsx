import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTRPC } from '../../lib/trpc';
import { supabase } from '../../lib/supabase';
import { getErrorMessage, toastError } from '../../lib/errors';
import { signOut, useCurrentUser } from '../../auth/auth-context';
import { starterApp } from '../../auth/desk/starter-app';
import { useTeamInvite } from '../../auth/desk/use-team-invite';
import { formatWait, useCountdown } from '../../auth/desk/use-countdown';
import { CodeInput } from '../../auth/desk/code-input';
import { InboxArt } from '../../auth/desk/art';
import { Actions, DeskAuthLayout, FORM, Steps, Title } from '../../auth/desk/layout';
import { Field, LineButton, SolidButton, TEXT_LINK } from '../../auth/desk/fields';

const CODE_LENGTH = 6;

/**
 * Still step 1: prove the inbox is theirs. Shown by the app for any signed-in
 * user whose email isn't confirmed; a correct code refreshes `auth.me`, and the
 * app moves on by itself.
 */
export function DeskVerifyPage() {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const { data: user } = useCurrentUser();
  const app = useMemo(() => starterApp(), []);
  const joining = !!useTeamInvite().invite?.seat;

  const [view, setView] = useState<'code' | 'expired' | 'email'>('code');
  const [code, setCode] = useState('');
  const [wrong, setWrong] = useState({ count: 0, triesLeft: 0 });
  const [resendAt, setResendAt] = useState<number | null>(null);
  const [hourlyLimit, setHourlyLimit] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const wait = useCountdown(resendAt);

  // Two of the same call: the one made on opening must not drive the button.
  const firstSend = useMutation(trpc.auth.sendEmailCode.mutationOptions());
  const send = useMutation(trpc.auth.sendEmailCode.mutationOptions());
  const verify = useMutation(trpc.auth.verifyEmailCode.mutationOptions());
  const changeEmail = useMutation(trpc.auth.changeSignupEmail.mutationOptions());

  function noteSend(res: { status: string; resendInSec: number }) {
    setResendAt(Date.now() + res.resendInSec * 1000);
    setHourlyLimit(res.status === 'limit');
  }

  // On opening: a code is usually waiting in the inbox already; this sends one
  // only if it isn't (they came back tomorrow, or signed up on another app).
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    firstSend.mutateAsync({ onlyIfNone: true }).then(noteSend, (err) => toastError(err));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function resend() {
    try {
      const res = await send.mutateAsync({});
      noteSend(res);
      if (res.status === 'limit') return;
      setCode('');
      setWrong({ count: 0, triesLeft: 0 });
      setView('code');
    } catch (err) {
      toastError(err);
    }
  }

  async function check(value: string) {
    if (value.length !== CODE_LENGTH || verify.isPending) return;
    try {
      const res = await verify.mutateAsync({ code: value });
      if (res.status === 'ok') {
        await qc.invalidateQueries({ queryKey: trpc.auth.me.queryKey() });
        return;
      }
      setCode('');
      if (res.status === 'expired') setView('expired');
      else setWrong((w) => ({ count: w.count + 1, triesLeft: res.triesLeft }));
    } catch (err) {
      toastError(err);
    }
  }

  async function submitEmail(e: FormEvent) {
    e.preventDefault();
    try {
      noteSend(await changeEmail.mutateAsync({ email: newEmail }));
      // The session still names the old address until it is renewed.
      await supabase.auth.refreshSession();
      await qc.invalidateQueries({ queryKey: trpc.auth.me.queryKey() });
      setCode('');
      setWrong({ count: 0, triesLeft: 0 });
      setView('code');
    } catch {
      /* shown under the field */
    }
  }

  const openChange = () => {
    changeEmail.reset();
    setNewEmail(user?.email ?? '');
    setView('email');
  };

  const checking = verify.isPending || verify.data?.status === 'ok';
  const resendLine =
    wait > 0 ? (
      <>
        {hourlyLimit ? 'You’ve had 5 codes this hour. Try again in' : 'Didn’t get it? Resend in'}{' '}
        <span className="tabular-nums">{formatWait(wait)}</span>
      </>
    ) : (
      <>
        Didn’t get it?{' '}
        <button type="button" onClick={() => void resend()} disabled={send.isPending} className={TEXT_LINK}>
          {send.isPending ? 'Sending…' : 'Send a new code'}
        </button>
      </>
    );

  return (
    <DeskAuthLayout
      app={app}
      headline={['Check your inbox.']}
      intro="We sent a 6-digit code to confirm it’s really you."
      art={<InboxArt />}
      corner={
        <button type="button" onClick={() => void signOut()} className="min-h-9 hover:text-[#0a0a0a]">
          Log out
        </button>
      }
    >
      {view === 'email' ? (
        <form onSubmit={submitEmail} className={FORM}>
          <Steps at={joining ? 2 : 1} invited={joining} />
          <Title sub="We’ll send a new code to the right address.">Change your email</Title>
          <Field
            label="Work email"
            type="email"
            required
            autoFocus
            autoComplete="email"
            autoCapitalize="none"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            error={changeEmail.isError ? getErrorMessage(changeEmail.error) : undefined}
          />
          <Actions>
            <SolidButton
              disabled={changeEmail.isPending || newEmail.trim().toLowerCase() === user?.email?.toLowerCase()}
            >
              {changeEmail.isPending ? 'Sending…' : 'Send code'}
            </SolidButton>
            <LineButton onClick={() => setView('code')}>Back</LineButton>
          </Actions>
        </form>
      ) : view === 'expired' ? (
        <div className={FORM}>
          <Steps at={joining ? 2 : 1} invited={joining} />
          <Title sub="Codes last 10 minutes, and 5 wrong tries cancel a code. Send a new one to keep going.">
            This code has expired
          </Title>
          <Actions>
            <SolidButton type="button" onClick={() => void resend()} disabled={wait > 0 || send.isPending}>
              {send.isPending
                ? 'Sending…'
                : wait > 0
                  ? `${hourlyLimit ? 'Try again' : 'Send a new code'} in ${formatWait(wait)}`
                  : 'Send a new code'}
            </SolidButton>
            {!joining && <LineButton onClick={openChange}>Change email</LineButton>}
          </Actions>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void check(code);
          }}
          className={FORM}
        >
          <Steps at={joining ? 2 : 1} invited={joining} />
          <Title
            sub={
              <>
                Code sent to <span className="break-all font-medium text-[#0a0a0a]">{user?.email}</span>
                {/* An invite only works for the address it was sent to. */}
                {!joining && (
                  <>
                    {' · '}
                    <button type="button" onClick={openChange} className={TEXT_LINK}>
                      Change
                    </button>
                  </>
                )}
              </>
            }
          >
            Verify your email
          </Title>
          <CodeInput
            length={CODE_LENGTH}
            value={code}
            onChange={setCode}
            onComplete={(c) => void check(c)}
            wrongCount={wrong.count}
            disabled={checking}
          />
          {wrong.count > 0 && code === '' && (
            <p role="alert" className="mt-3 text-[13px] leading-[18px] text-[#d92d20]">
              That code doesn’t match. {wrong.triesLeft} {wrong.triesLeft === 1 ? 'try' : 'tries'} left.
            </p>
          )}
          <Actions>
            <SolidButton disabled={code.length !== CODE_LENGTH || checking}>
              {checking ? 'Checking…' : 'Verify'}
            </SolidButton>
            <p className="text-[13px] leading-5 text-[#6c7272]">{resendLine}</p>
          </Actions>
        </form>
      )}
    </DeskAuthLayout>
  );
}
