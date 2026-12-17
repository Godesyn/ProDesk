import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronRight, UsersRound, X } from '../icons';
import { toast } from 'sonner';
import type { RouterInputs, RouterOutputs } from '@server/trpc/router';
import type { DeskApp } from '@server/modules/desk/apps';
import { accessChoice, permissionsFor, type AccessChoice, type AppRole } from '@server/modules/desk/roles';
import { useTRPC } from '../../lib/trpc';
import { getErrorMessage, toastError } from '../../lib/errors';
import { cn } from '../../lib/utils';
import { PERMISSION_GROUPS, permissionLabel, togglePermission } from '../../pages/agency/constants';
import { useConfirm } from '../ui/confirm-dialog';
import { AppTile, PRODESK_APPS } from './app-tile';
import { Empty, Grey, LoadError } from './states';
import { Btn, CARD, Chip, EYEBROW, Face, Modal, initialsOf } from './ui';

type Brand = { id: string; name: string };
type Person = RouterOutputs['desk']['team'][number];
type Permissions = RouterInputs['staff']['updatePermissions']['permissions'];

/**
 * Everyone who can work on a brand. The same people whichever app you look from;
 * inside one (`app`) only what they may do there is shown.
 */
export function TeamList({ brand, app, onInvite }: { brand: Brand; app?: DeskApp; onInvite: () => void }) {
  const trpc = useTRPC();
  const { data: team, isLoading, isError, refetch } = useQuery(trpc.desk.team.queryOptions({ brandId: brand.id }));
  const [editing, setEditing] = useState<Person | null>(null);
  const columns = app
    ? 'md:grid md:grid-cols-[minmax(0,2.4fr)_1fr_84px_16px] md:items-center md:gap-3'
    : 'md:grid md:grid-cols-[minmax(0,1.9fr)_1fr_1fr_1fr_84px_16px] md:items-center md:gap-3';

  if (isError) return <LoadError what="your team" onRetry={() => void refetch()} />;
  if (isLoading || !team) return <Grey className="h-[120px]" />;
  if (app && team.length === 1) {
    return (
      <Empty icon={<UsersRound />} title="It’s just you for now" actions={<Btn look="app" onClick={onInvite}>Invite people</Btn>}>
        Invite people to edit or look at {WORK[app]}. Members can’t see billing.
      </Empty>
    );
  }
  // Inside an app, the people who can open it come first.
  const people = app ? [...team].sort((a, b) => Number(!a[app]) - Number(!b[app])) : team;

  return (
    <>
      <div className={cn(CARD, 'overflow-hidden')}>
        <div className={cn(EYEBROW, columns, 'border-b border-[#eceeee] bg-[#fafbfb] px-4 py-2.5 max-md:hidden')}>
          <span>Person</span>
          {app ? (
            <span>Role</span>
          ) : (
            <>
              <span>ProDesk role</span>
              <span>Addey</span>
              <span>SigKitt</span>
            </>
          )}
          <span>Status</span>
          <span />
        </div>
        <ul className="divide-y divide-[#f0f2f2]">
          {people.map((p) => {
            const row = <PersonRow person={p} app={app} columns={columns} />;
            return (
              <li key={p.id ?? 'owner'}>
                {p.id ? (
                  <button
                    type="button"
                    onClick={() => setEditing(p)}
                    aria-label={`Change ${p.name ?? p.email}’s access`}
                    className="w-full text-left outline-none hover:bg-[#fafbfb] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#121414]"
                  >
                    {row}
                  </button>
                ) : (
                  row
                )}
              </li>
            );
          })}
        </ul>
      </div>
      {editing && <AccessModal person={editing} brand={brand} onClose={() => setEditing(null)} />}
    </>
  );
}

const WORK: Record<DeskApp, string> = { addey: 'codes', sigkitt: 'signatures' };

function PersonRow({ person: p, app, columns }: { person: Person; app?: DeskApp; columns: string }) {
  const role = app && (p.id ? p[app] : 'Owner');
  return (
    <div className={cn(columns, 'px-4 py-3 text-[12.5px]')}>
      <div className="flex min-w-0 items-center gap-2.5">
        <Face src={p.photo} initials={initialsOf(p.name ?? p.email)} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-medium leading-[17px]">{p.name ?? p.email}</p>
          {p.name && <p className="truncate text-[11.5px] leading-4 text-[#6c7272]">{p.email}</p>}
        </div>
        <span className="md:hidden">
          <Status pending={p.pending} />
        </span>
      </div>
      {app ? (
        <RoleText role={role} />
      ) : (
        <>
          <span className="max-md:hidden">{p.role}</span>
          <RoleText role={p.addey} />
          <RoleText role={p.sigkitt} />
        </>
      )}
      <p className="mt-1.5 pl-[42px] text-[12px] text-[#6c7272] md:hidden">
        {app ? (role ?? 'No access') : `${p.role} · Addey: ${p.addey ?? 'No access'} · SigKitt: ${p.sigkitt ?? 'No access'}`}
      </p>
      <span className="max-md:hidden">
        <Status pending={p.pending} />
      </span>
      {p.id && <ChevronRight className="h-3.5 w-3.5 text-[#9aa0a0] max-md:hidden" aria-hidden />}
    </div>
  );
}

const RoleText = ({ role }: { role: string | null | undefined }) => (
  <span className={cn('max-md:hidden', !role && 'text-[#6c7272]')}>{role ?? 'No access'}</span>
);

const Status = ({ pending }: { pending: boolean }) => (
  <Chip tone={pending ? 'amber' : 'green'}>{pending ? 'Invited' : 'Active'}</Chip>
);

/* ── Choosing access ────────────────────────────────────────────────────── */

const ROLE_CHOICES = { member: 'Member', admin: 'Admin' } as const;
const ADDEY_CHOICES = { edit: 'Can edit', view: 'Can view', none: 'No access' } as const;
const SIGKITT_CHOICES = { edit: 'Can edit', none: 'No access' } as const;

function Choose<T extends string>({
  label,
  lead,
  value,
  options,
  onChange,
}: {
  label: string;
  lead?: ReactNode;
  value: T;
  options: Record<T, string>;
  onChange: (v: T) => void;
}) {
  return (
    <label className="flex min-h-[52px] items-center gap-3 border-b border-[#f0f2f2] py-2">
      {lead}
      <span className="flex-1 text-[13px] font-medium">{label}</span>
      <span className="relative">
        <select
          value={value}
          onChange={(e) => onChange(e.target.value as T)}
          className="h-10 appearance-none rounded-[6px] border border-[#dcdfe0] bg-white pl-3 pr-8 text-[16px] outline-none focus-visible:ring-2 focus-visible:ring-[#121414] md:h-9 md:text-[13px]"
        >
          {(Object.keys(options) as T[]).map((k) => (
            <option key={k} value={k}>
              {options[k]}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6c7272]" />
      </span>
    </label>
  );
}

/** What the three choices above already answer; the rest are the earlier tools. */
const ASKED = new Set(['brandDashboard', 'staffManagement', 'subscriptions', 'links', 'linksViewer', 'signatures']);
const OTHER_TOOLS = PERMISSION_GROUPS.brand
  .map((g) => ({ title: g.title, keys: g.keys.filter((k) => !ASKED.has(k)) }))
  .filter((g) => g.keys.length > 0);

/** Everything someone may do in the brand, app by app. */
function AccessFields({ value, onChange }: { value: string[]; onChange: (permissions: string[]) => void }) {
  const choice = accessChoice(value);
  const set = (part: Partial<AccessChoice>) => onChange(permissionsFor({ ...choice, ...part }, value));
  return (
    <div>
      <Choose
        label="ProDesk role"
        value={choice.admin ? 'admin' : 'member'}
        options={ROLE_CHOICES}
        onChange={(v) => set({ admin: v === 'admin' })}
      />
      <Choose
        label="Addey"
        lead={<AppTile app="addey" className="h-7 w-7" />}
        value={choice.addey}
        options={ADDEY_CHOICES}
        onChange={(addey) => set({ addey })}
      />
      <Choose
        label="SigKitt"
        lead={<AppTile app="sigkitt" className="h-7 w-7" />}
        value={choice.sigkitt}
        options={SIGKITT_CHOICES}
        onChange={(sigkitt) => set({ sigkitt })}
      />
      <p className="mt-2.5 text-[12px] leading-[17px] text-[#6c7272]">
        {choice.admin
          ? 'Admins can invite people, add apps and see billing.'
          : 'Members work in the apps you give them. They can’t see billing.'}
      </p>
      <details className="group mt-3 rounded-[8px] border border-[#e2e4e5]">
        <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between px-3 text-[12.5px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-[#121414]">
          Access to your other tools
          <ChevronDown className="h-3.5 w-3.5 text-[#6c7272] transition-transform group-open:rotate-180" />
        </summary>
        <div className="space-y-3 border-t border-[#eceeee] p-3">
          {OTHER_TOOLS.map((g) => (
            <fieldset key={g.title}>
              <legend className={cn(EYEBROW, 'mb-1.5')}>{g.title}</legend>
              <div className="flex flex-wrap gap-1.5">
                {g.keys.map((key) => {
                  const on = value.includes(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={on}
                      onClick={() => onChange([...togglePermission(new Set(value), key)])}
                      className={cn(
                        'min-h-9 rounded-full border px-3 text-[12px] outline-none focus-visible:ring-2 focus-visible:ring-[#121414] focus-visible:ring-offset-1 md:min-h-7',
                        on ? 'border-[#121414] bg-[#121414] text-white' : 'border-[#dcdfe0] text-[#4b4f4f] hover:bg-[#f5f6f6]',
                      )}
                    >
                      {permissionLabel(key)}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </div>
      </details>
    </div>
  );
}

/** Inside one app there's one thing to choose: what they may do there. */
const APP_ROLES: Record<DeskApp, { id: AppRole; about: string; access: AccessChoice }[]> = {
  addey: [
    { id: 'Admin', about: 'Billing, team and every link', access: { admin: true, addey: 'edit', sigkitt: 'none' } },
    { id: 'Editor', about: 'Create and change links and campaigns', access: { admin: false, addey: 'edit', sigkitt: 'none' } },
    { id: 'Viewer', about: 'See links and analytics only', access: { admin: false, addey: 'view', sigkitt: 'none' } },
  ],
  sigkitt: [
    { id: 'Admin', about: 'Billing, team and every signature', access: { admin: true, addey: 'none', sigkitt: 'edit' } },
    { id: 'Editor', about: 'Create and change signatures and banners', access: { admin: false, addey: 'none', sigkitt: 'edit' } },
  ],
};

function AppRoleCards({ app, value, onChange }: { app: DeskApp; value: AppRole; onChange: (role: AppRole) => void }) {
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-1.5 text-[12.5px] font-medium leading-4">Role</legend>
      <div className="space-y-1.5">
        {APP_ROLES[app].map((r) => (
          <label
            key={r.id}
            className={cn(
              'flex cursor-pointer items-start gap-3 rounded-[8px] border px-3 py-2.5 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#121414]',
              value === r.id ? 'border-[var(--app,#121414)] bg-[var(--app-pale,#f5f6f6)]' : 'border-[#e2e4e5] hover:bg-[#fafbfb]',
            )}
          >
            <input
              type="radio"
              name={name}
              checked={value === r.id}
              onChange={() => onChange(r.id)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--app,#121414)] outline-none"
            />
            <span>
              <span className="block text-[13.5px] font-semibold leading-5">{r.id}</span>
              <span className="block text-[12px] leading-[17px] text-[#5b6060]">{r.about}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/* ── Inviting ───────────────────────────────────────────────────────────── */

const isEmail = (text: string) => /^\S+@\S+\.\S+$/.test(text);

/** Several addresses in one box: a comma, a space or Enter finishes each. */
function EmailsField({
  emails,
  typing,
  error,
  onChange,
}: {
  emails: string[];
  typing: string;
  error: ReactNode;
  onChange: (emails: string[], typing: string) => void;
}) {
  const id = useId();
  const finish = (text: string) => {
    const found = text.split(/[\s,;]+/).filter(Boolean).map((e) => e.toLowerCase());
    onChange([...new Set([...emails, ...found])], '');
  };
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[12.5px] font-medium leading-4">
        Email addresses
      </label>
      <div
        className={cn(
          'flex min-h-11 flex-wrap items-center gap-1.5 rounded-[8px] border bg-white p-1.5 md:min-h-10',
          error
            ? 'border-[#d92d20]'
            : 'border-[#dcdfe0] focus-within:border-[var(--app,#8a8f8f)] focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,var(--app,#8a8f8f)_16%,transparent)]',
        )}
      >
        {emails.map((email) => (
          <span
            key={email}
            className={cn(
              'flex h-8 max-w-full items-center gap-0.5 rounded-full pl-3 text-[12.5px] font-medium md:h-7',
              isEmail(email) ? 'bg-[var(--app-pale,#eef0f0)]' : 'bg-[#fdecec] text-[#b42318]',
            )}
          >
            <span className="truncate">{email}</span>
            <button
              type="button"
              aria-label={`Remove ${email}`}
              onClick={() => onChange(emails.filter((e) => e !== email), typing)}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[#121414] md:h-7 md:w-7"
            >
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          </span>
        ))}
        <input
          id={id}
          type="text"
          inputMode="email"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          aria-invalid={!!error}
          aria-describedby={`${id}-note`}
          value={typing}
          placeholder={emails.length ? '' : 'name@company.com'}
          onChange={(e) => (/[\s,;]/.test(e.target.value) ? finish(e.target.value) : onChange(emails, e.target.value))}
          onBlur={() => typing.trim() && finish(typing)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && typing.trim()) {
              e.preventDefault();
              finish(typing);
            } else if (e.key === 'Backspace' && !typing && emails.length) {
              onChange(emails.slice(0, -1), '');
            }
          }}
          className="h-8 min-w-[160px] flex-1 bg-transparent px-1.5 text-[16px] outline-none placeholder:text-[#8a8f8f] md:h-7 md:text-[13.5px]"
        />
      </div>
      <p id={`${id}-note`} role={error ? 'alert' : undefined} className={cn('mt-1.5 text-[12px] leading-[17px]', error ? 'text-[#b42318]' : 'text-[#6c7272]')}>
        {error || 'We’ll email each of them a link to join.'}
      </p>
    </div>
  );
}

export function InviteModal({ brand, app, onClose }: { brand: Brand; app?: DeskApp; onClose: () => void }) {
  const trpc = useTRPC();
  const changed = useTeamChanged();
  const [emails, setEmails] = useState<string[]>([]);
  const [typing, setTyping] = useState('');
  const [role, setRole] = useState<AppRole>('Editor');
  const [permissions, setPermissions] = useState<string[]>(() => permissionsFor({ admin: false, addey: 'edit', sigkitt: 'none' }, []));
  const [problem, setProblem] = useState<ReactNode>(null);
  const [busy, setBusy] = useState(false);
  const invite = useMutation(trpc.staff.invite.mutationOptions());

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const all = [...new Set([...emails, ...(typing.trim() ? [typing.trim().toLowerCase()] : [])])];
    setEmails(all);
    setTyping('');
    if (!all.length) return setProblem('Enter an email address.');
    const wrong = all.find((email) => !isEmail(email));
    if (wrong) return setProblem(`“${wrong}” isn’t a full email address.`);

    const access = app ? permissionsFor(APP_ROLES[app].find((r) => r.id === role)!.access, []) : permissions;
    const failed: { email: string; why: string }[] = [];
    setBusy(true);
    for (const email of all) {
      try {
        await invite.mutateAsync({ orgType: 'brand', orgId: brand.id, email, permissions: access as Permissions });
      } catch (err) {
        failed.push({ email, why: getErrorMessage(err) });
      }
    }
    setBusy(false);
    const sent = all.length - failed.length;
    if (sent) {
      toast.success(sent === 1 ? `Invite sent to ${all.find((email) => !failed.some((f) => f.email === email))}` : `${sent} invites sent`);
      void changed();
    }
    if (!failed.length) return onClose();
    // What didn't work stays in the box, with why.
    setEmails(failed.map((f) => f.email));
    setProblem(failed.map((f) => <span key={f.email} className="block">{all.length > 1 ? `${f.email}: ${f.why}` : f.why}</span>));
  };

  const many = emails.length + (typing.trim() ? 1 : 0);
  return (
    <Modal title={app ? `Invite to ${PRODESK_APPS[app].name}` : 'Invite teammates'} focusFirst="input" onClose={onClose} className="max-w-[440px]">
      <form onSubmit={(e) => void submit(e)} noValidate className="p-5">
        {app && (
          <p className="mb-4 text-[12.5px] leading-[18px] text-[#6c7272]">
            They’ll join {brand.name} in ProDesk with access to {PRODESK_APPS[app].name}.
          </p>
        )}
        <EmailsField
          emails={emails}
          typing={typing}
          error={problem}
          onChange={(list, text) => {
            setEmails(list);
            setTyping(text);
            setProblem(null);
          }}
        />
        <div className={app ? 'mt-4' : 'mt-3'}>
          {app ? <AppRoleCards app={app} value={role} onChange={setRole} /> : <AccessFields value={permissions} onChange={setPermissions} />}
        </div>
        <div className="mt-5 flex justify-end gap-2 max-md:[&>*]:h-11 max-md:[&>*]:flex-1">
          <Btn look="outline" onClick={onClose}>
            Cancel
          </Btn>
          <Btn look="app" type="submit" disabled={busy}>
            {busy ? 'Sending…' : many > 1 ? `Send ${many} invites` : 'Send invite'}
          </Btn>
        </div>
      </form>
    </Modal>
  );
}

/** Someone was invited, changed or removed: everything that lists or counts people. */
function useTeamChanged() {
  const trpc = useTRPC();
  const qc = useQueryClient();
  return () =>
    Promise.all(
      [trpc.desk.team, trpc.desk.home, trpc.staff.list, trpc.addey.settings].map((query) => qc.invalidateQueries(query.pathFilter())),
    );
}

function AccessModal({ person, brand, onClose }: { person: Person; brand: Brand; onClose: () => void }) {
  const trpc = useTRPC();
  const confirm = useConfirm();
  const changed = useTeamChanged();
  const id = person.id!;
  const name = person.name ?? person.email;
  const [permissions, setPermissions] = useState<string[]>(person.permissions ?? []);

  const done = (message: string) => async () => {
    toast.success(message);
    await changed();
    onClose();
  };
  const save = useMutation({
    ...trpc.staff.updatePermissions.mutationOptions(),
    onSuccess: done('Access updated'),
    onError: (e) => toastError(e),
  });
  const remove = useMutation({
    ...trpc.staff.remove.mutationOptions(),
    onSuccess: done(person.pending ? 'Invite cancelled' : `${name} was removed`),
    onError: (e) => toastError(e),
  });
  const resend = useMutation({
    ...trpc.staff.resend.mutationOptions(),
    onSuccess: () => toast.success(`Invite sent again to ${person.email}`),
    onError: (e) => toastError(e),
  });

  const askRemove = async () => {
    const sure = await confirm({
      title: person.pending ? `Cancel the invite to ${name}?` : `Remove ${name}?`,
      description: person.pending
        ? 'The link in their email will stop working.'
        : `They won’t be able to open ${brand.name} any more.`,
      confirmLabel: person.pending ? 'Cancel invite' : 'Remove',
      cancelLabel: 'Keep',
      destructive: true,
    });
    if (sure) remove.mutate({ id });
  };

  return (
    <Modal title={name} onClose={onClose} className="max-w-[440px]">
      <div className="p-5">
        {person.pending && (
          <div className="mb-3 flex items-center justify-between gap-3 rounded-[8px] bg-[#fdf6e9] py-1 pl-3 pr-1 text-[12.5px]">
            Hasn’t joined yet
            <Btn look="ghost" disabled={resend.isPending} onClick={() => resend.mutate({ id })}>
              Send again
            </Btn>
          </div>
        )}
        <AccessFields value={permissions} onChange={setPermissions} />
        <div className="mt-5 flex items-center justify-between gap-2">
          <Btn look="danger" disabled={remove.isPending} onClick={() => void askRemove()}>
            {person.pending ? 'Cancel invite' : 'Remove from team'}
          </Btn>
          <Btn look="app" disabled={save.isPending} onClick={() => save.mutate({ id, permissions: permissions as Permissions })}>
            {save.isPending ? 'Saving…' : 'Save'}
          </Btn>
        </div>
      </div>
    </Modal>
  );
}
