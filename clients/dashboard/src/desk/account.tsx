import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, LogOut } from '@shared/components/icons';
import { toast } from 'sonner';
import { useTRPC } from '@shared/lib/trpc';
import { getErrorMessage, toastError } from '@shared/lib/errors';
import { uploadFile } from '@shared/lib/storage';
import { StorageBucket } from '@shared/lib/storage-buckets';
import { supabase } from '@shared/lib/supabase';
import { cn } from '@shared/lib/utils';
import { signOut, useCurrentUser } from '@shared/auth/auth-context';
import { Field, MIN_PASSWORD, PasswordField, passwordStrength } from '@shared/auth/desk/fields';
import { useConfirm } from '@shared/components/ui/confirm-dialog';
import type { Vendor } from '../suite/data';
import { SETTINGS_TABS } from './settings';
import type { SettingsTab } from './settings-tabs';
import { Btn, CARD, Chip, EYEBROW, Face, Modal, Switch } from '@shared/components/prodesk/ui';

const PHOTO_MAX_MB = 5;

/** Ask first, then end the session everywhere on this device. */
export function useLogOut() {
  const confirm = useConfirm();
  return async () => {
    const sure = await confirm({
      title: 'Log out?',
      description: 'You’ll need to log in again to reach your brands.',
      confirmLabel: 'Log out',
    });
    if (sure) await signOut();
  };
}

export function AccountPage({
  me,
  isMobile,
  onSettings,
  onSupport,
}: {
  me: Vendor;
  isMobile: boolean;
  onSettings: (tab: SettingsTab) => void;
  onSupport: () => void;
}) {
  const logOut = useLogOut();
  return (
    <div className="mx-auto w-full max-w-[720px] px-4 pb-10 pt-5 md:px-6 md:pt-8">
      <h1 className="text-[20px] font-semibold leading-7">Account</h1>
      <p className="text-[12.5px] leading-[18px] text-[#6c7272]">Your ProDesk login. The same in every app and brand.</p>

      <div className="mt-5 space-y-4">
        <Profile me={me} />
        {isMobile && (
          <Card title="Workspace">
            {SETTINGS_TABS.map((t) => (
              <LinkRow key={t.id} icon={<t.icon className="h-4 w-4" strokeWidth={1.75} />} onClick={() => onSettings(t.id)}>
                {t.label}
              </LinkRow>
            ))}
            <LinkRow onClick={onSupport}>Support</LinkRow>
          </Card>
        )}
        <Security />
        <Notifications />
        <Btn look="outline" className="w-full md:w-auto" onClick={() => void logOut()}>
          <LogOut className="h-3.5 w-3.5" /> Log out
        </Btn>
      </div>
    </div>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={cn(CARD, 'overflow-hidden')}>
      <h2 className={cn(EYEBROW, 'border-b border-[#eceeee] bg-[#fafbfb] px-4 py-2.5')}>{title}</h2>
      <div className="divide-y divide-[#f0f2f2]">{children}</div>
    </section>
  );
}

function LinkRow({ icon, children, onClick }: { icon?: ReactNode; children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-12 w-full items-center gap-3 px-4 text-left text-[13.5px] font-medium outline-none hover:bg-[#fafbfb] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#121414]"
    >
      {icon}
      <span className="flex-1">{children}</span>
      <ArrowRight className="h-4 w-4 text-[#6c7272]" />
    </button>
  );
}

function SettingRow({ title, note, children }: { title: string; note: string; children?: ReactNode }) {
  return (
    <div className="flex min-h-[60px] items-center justify-between gap-4 px-4 py-2.5">
      <div className="min-w-0">
        <p className="text-[13px] font-medium">{title}</p>
        <p className="text-[12px] leading-[17px] text-[#6c7272]">{note}</p>
      </div>
      {children}
    </div>
  );
}

/* ── Who you are ────────────────────────────────────────────────────────── */

function Profile({ me }: { me: Vendor }) {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const { data: user } = useCurrentUser();
  const { data: brands } = useQuery(trpc.brands.mine.queryOptions());
  const [first, setFirst] = useState(user?.firstName ?? '');
  const [last, setLast] = useState(user?.lastName ?? '');
  const [uploading, setUploading] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const owned = brands?.filter((b) => b.isOwner).length ?? 0;

  const update = useMutation(trpc.users.updateProfile.mutationOptions());
  const refresh = () => qc.invalidateQueries({ queryKey: trpc.auth.me.queryKey() });

  const onPhoto = async (picked: File | undefined) => {
    if (!picked || !user) return;
    if (picked.size > PHOTO_MAX_MB * 1024 * 1024) {
      toast.error(`Pick a photo under ${PHOTO_MAX_MB} MB.`);
      return;
    }
    setUploading(true);
    try {
      const profileUrl = await uploadFile(StorageBucket.Uploads, `profiles/${user.id}`, picked);
      await update.mutateAsync({ profileUrl });
      await refresh();
      toast.success('Photo updated');
    } catch (e) {
      toastError(e);
    } finally {
      setUploading(false);
    }
  };

  const removePhoto = async () => {
    try {
      await update.mutateAsync({ profileUrl: null });
      await refresh();
      toast.success('Photo removed');
    } catch (e) {
      toastError(e);
    }
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await update.mutateAsync({ firstName: first.trim(), lastName: last.trim() });
      await refresh();
      toast.success('Saved');
    } catch (err) {
      toastError(err);
    }
  };

  return (
    <form onSubmit={(e) => void save(e)} className={cn(CARD, 'p-4 md:p-5')}>
      <div className="flex flex-wrap items-center gap-3.5">
        <Face src={me.profileUrl} initials={me.initials} className="h-14 w-14 text-[17px]" />
        <div className="min-w-[140px] flex-1">
          <p className="truncate text-[15px] font-semibold">{me.name}</p>
          <p className="truncate text-[12px] text-[#6c7272]">
            {owned > 0 ? `Owner of ${owned} ${owned === 1 ? 'brand' : 'brands'}` : me.email}
          </p>
        </div>
        <Btn look="outline" disabled={uploading} onClick={() => file.current?.click()}>
          {uploading ? 'Uploading…' : me.profileUrl ? 'Change photo' : 'Add photo'}
        </Btn>
        {me.profileUrl && (
          <Btn look="outline" disabled={uploading || update.isPending} onClick={() => void removePhoto()}>
            Remove
          </Btn>
        )}
        <input
          ref={file}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => {
            void onPhoto(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>
      <div className="mt-4 grid grid-cols-1 gap-3.5 md:grid-cols-2">
        <Field label="First name" value={first} onChange={(e) => setFirst(e.target.value)} autoComplete="given-name" maxLength={60} />
        <Field label="Last name" value={last} onChange={(e) => setLast(e.target.value)} autoComplete="family-name" maxLength={60} />
        <div className="md:col-span-2">
          <Field label="Email" value={me.email} disabled hint="This is how you log in, so it can’t be changed here." />
        </div>
      </div>
      <div className="mt-4 flex justify-end">
        <Btn type="submit" disabled={update.isPending || uploading}>
          Save
        </Btn>
      </div>
    </form>
  );
}

/* ── Security ───────────────────────────────────────────────────────────── */

function Security() {
  const [changing, setChanging] = useState(false);
  const confirm = useConfirm();
  const { data: ways } = useQuery({
    queryKey: ['sign-in-ways'],
    queryFn: async () => {
      const { data, error } = await supabase.auth.getUserIdentities();
      if (error) throw error;
      return data.identities.map((i) => i.provider);
    },
    staleTime: Infinity,
    retry: false,
  });
  const google = ways?.includes('google');

  const endOthers = async () => {
    const sure = await confirm({
      title: 'Log out everywhere else?',
      description: 'Other phones and computers will need to log in again. This one stays logged in.',
      confirmLabel: 'Log out the others',
    });
    if (!sure) return;
    const { error } = await supabase.auth.signOut({ scope: 'others' });
    if (error) toastError(error);
    else toast.success('Logged out everywhere else');
  };

  return (
    <Card title="Security">
      <SettingRow title="Password" note="Pick one you don’t use anywhere else.">
        <Btn look="outline" onClick={() => setChanging(true)}>
          Change
        </Btn>
      </SettingRow>
      <SettingRow title="Two-step login" note="A code from your phone as well as your password.">
        <Chip>Coming soon</Chip>
      </SettingRow>
      {ways && (
        <SettingRow
          title="Google"
          note={google ? 'You can log in with Google.' : 'Use “Continue with Google” with this email to connect it.'}
        >
          <Chip tone={google ? 'green' : 'grey'}>{google ? 'Connected' : 'Not connected'}</Chip>
        </SettingRow>
      )}
      <SettingRow title="Other devices" note="Lost a phone, or used a shared computer?">
        <Btn look="outline" onClick={() => void endOthers()}>
          Log out others
        </Btn>
      </SettingRow>
      {changing && <PasswordModal onClose={() => setChanging(false)} />}
    </Card>
  );
}

function PasswordModal({ onClose }: { onClose: () => void }) {
  const trpc = useTRPC();
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const change = useMutation({
    ...trpc.users.changePassword.mutationOptions(),
    onSuccess: () => {
      toast.success('Password changed');
      onClose();
    },
    onError: (e) => setProblem(getErrorMessage(e)),
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (password.length < MIN_PASSWORD) return setProblem(`Use at least ${MIN_PASSWORD} characters.`);
    change.mutate({ newPassword: password });
  };
  return (
    <Modal title="Change password" focusFirst="input" onClose={onClose} className="max-w-[400px]">
      <form onSubmit={submit} noValidate className="p-5">
        <PasswordField
          label="New password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            setProblem(null);
          }}
          strength={passwordStrength(password)}
          error={problem ?? undefined}
          hint={`At least ${MIN_PASSWORD} characters.`}
          autoComplete="new-password"
        />
        <div className="mt-5 flex justify-end gap-2 max-md:[&>*]:flex-1">
          <Btn look="outline" onClick={onClose}>
            Cancel
          </Btn>
          <Btn type="submit" disabled={change.isPending}>
            {change.isPending ? 'Saving…' : 'Change password'}
          </Btn>
        </div>
      </form>
    </Modal>
  );
}

/* ── Emails we send you ─────────────────────────────────────────────────── */

const CHANNELS = [
  { id: 'task', title: 'Tasks', note: 'When something is assigned to you, approved or due.' },
  { id: 'chat', title: 'Chat', note: 'Messages from agencies and teammates.' },
] as const;

function Notifications() {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const { data } = useQuery(trpc.users.unsubscribedChannels.queryOptions());
  const off = new Set<string>(data?.channels ?? []);
  const toggle = useMutation({
    ...trpc.users.toggleUnsubscribeChannel.mutationOptions(),
    onSuccess: () => qc.invalidateQueries({ queryKey: trpc.users.unsubscribedChannels.queryKey() }),
    onError: (e) => toastError(e),
  });
  return (
    <Card title="Notifications">
      {CHANNELS.map((c) => {
        const on = !off.has(c.id);
        return (
          <SettingRow key={c.id} title={c.title} note={c.note}>
            <Switch
              on={on}
              label={`${c.title} notifications`}
              disabled={!data || toggle.isPending}
              onChange={() => toggle.mutate({ channel: c.id, unsubscribe: on })}
              className="-mr-1"
            />
          </SettingRow>
        );
      })}
    </Card>
  );
}
