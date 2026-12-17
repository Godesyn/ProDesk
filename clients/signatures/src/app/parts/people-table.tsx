/** A list of people with what state their signature is in, and everything that can be done for them. */
import { useMemo, useState, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Download, Ellipsis, Eye, MoveRight, PenLine, Send, Trash2 } from '@shared/components/icons';
import { toast } from 'sonner';
import { JOB_TITLE_MAX } from '@server/modules/signatures/checks';
import { personContent } from '@server/modules/signatures/content';
import { EMAIL_APP_NAMES, type EmailApp, type InstallStatus } from '@server/modules/signatures/install-status';
import { dayMonth, plural } from '@shared/lib/desk-format';
import { getErrorMessage, toastError } from '@shared/lib/errors';
import { saveFile, zipFile } from '@shared/lib/files';
import { useTRPC } from '@shared/lib/trpc';
import { cn } from '@shared/lib/utils';
import { Note, Select, Text } from '@shared/components/prodesk/page';
import { Btn, CARD, Chip, Face, IconBtn, Modal, initialsOf } from '@shared/components/prodesk/ui';
import { useConfirm } from '@shared/components/ui/confirm-dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@shared/components/ui/dropdown-menu';
import { useSigkitt, type Person } from '../sigkitt';
import { useSigkittInvalidate } from '../use-invalidate';
import { emailHtml } from './copy';
import { drawnData } from './drawn';
import { PictureField, useUpload } from './pieces';
import { EmailFrame } from './preview';

const STATUS: Record<InstallStatus, { name: string; tone: 'green' | 'amber' | 'grey' | 'blue' }> = {
  installed: { name: 'Installed', tone: 'green' },
  'old-design': { name: 'Has the old design', tone: 'amber' },
  invited: { name: 'Invited', tone: 'blue' },
  'not-installed': { name: 'Not installed', tone: 'amber' },
  waiting: { name: 'Waiting for a card', tone: 'grey' },
};

export function StatusChip({ person }: { person: Person }) {
  const { name, tone } = STATUS[person.status];
  const app = person.installedApp as EmailApp | null;
  return (
    <Chip tone={tone}>
      {name}
      {person.status === 'installed' && app && app !== 'other' ? ` · ${EMAIL_APP_NAMES[app]}` : ''}
    </Chip>
  );
}

/** Things that happen to several people at once, shared by the table and the pages around it. */
export function usePeopleActions() {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const { brand, departments, price, free } = useSigkitt();
  const { afterTeamChange } = useSigkittInvalidate();
  const onError = (e: unknown) => toastError(e);
  const send = useMutation(
    trpc.sigkitt.people.sendSteps.mutationOptions({
      onSuccess: async ({ sent, withoutEmail }) => {
        await afterTeamChange();
        if (sent) toast.success(`Steps sent to ${plural(sent, 'person', 'people')}`);
        if (withoutEmail) toast(`${plural(withoutEmail, 'person has', 'people have')} no email address, so we couldn’t write to them.`);
      },
      onError,
    }),
  );
  const remove = useMutation(trpc.sigkitt.people.remove.mutationOptions({ onSuccess: afterTeamChange, onError }));

  /** Each signature as a file, for apps where someone else puts them in. */
  const download = async (people: Person[]) => {
    const busy = toast.loading(people.length === 1 ? 'Getting it ready…' : `Getting ${people.length} signatures ready…`);
    try {
      const files = await Promise.all(
        people.map(async (p) => {
          const department = departments.find((d) => d.id === p.departmentId) ?? departments[0]!;
          const html = await emailHtml(drawnData(personContent(department.look, p)), { brandId: brand.id, memberId: p.id, departmentId: department.id }, (requests) =>
            qc.fetchQuery({ ...trpc.signatures.icons.batchColorize.queryOptions({ brandId: brand.id, requests }), staleTime: Infinity }),
          );
          const name = `${p.fullName.replace(/[\\/:*?"<>|]/g, '')} signature.html`;
          return new File([`<!doctype html><html><head><meta charset="utf-8"><title>${name}</title></head><body>${html}</body></html>`], name, { type: 'text/html' });
        }),
      );
      saveFile(files.length === 1 ? files[0]! : await zipFile(`${brand.name} signatures.zip`, files));
      toast.dismiss(busy);
    } catch (e) {
      toast.error(getErrorMessage(e), { id: busy });
    }
  };

  return {
    sending: send.isPending,
    sendSteps: (people: Person[]) => send.mutateAsync({ brandId: brand.id, ids: people.map((p) => p.id) }).catch(() => {}),
    download,
    remove: async (people: Person[]) => {
      const one = people.length === 1 ? people[0]!.fullName : plural(people.length, 'person', 'people');
      const seats = people.filter((p) => p.isActive).length;
      const sure = await confirm({
        title: `Remove ${one} from SigKitt?`,
        description: `${people.length === 1 ? 'Their seat stops' : 'Their seats stop'} tomorrow${price && !free && seats ? `, so you pay ${price} less for each` : ''}. The signature in their email stays as it is, but campaign banners stop.`,
        confirmLabel: 'Remove',
        destructive: true,
      });
      if (sure) await remove.mutateAsync({ brandId: brand.id, ids: people.map((p) => p.id) }).catch(() => {});
      return sure;
    },
  };
}

export function PeopleTable({ people, showDepartment }: { people: Person[]; showDepartment?: boolean }) {
  const { departments, isAdmin, timeZone } = useSigkitt();
  const actions = usePeopleActions();
  const [ticked, setTicked] = useState<string[]>([]);
  const [open, setOpen] = useState<{ what: 'view' | 'edit' | 'move'; people: Person[] } | null>(null);
  const chosen = people.filter((p) => ticked.includes(p.id));
  const all = people.length > 0 && chosen.length === people.length;
  const grid = showDepartment ? 'md:grid-cols-[20px_minmax(0,2.2fr)_minmax(0,1fr)_minmax(0,1.3fr)_auto]' : 'md:grid-cols-[20px_minmax(0,2.4fr)_minmax(0,1.4fr)_auto]';
  return (
    <>
      {chosen.length > 0 && (
        <div className="sticky top-14 z-10 mb-3 flex flex-wrap items-center gap-2 rounded-[10px] bg-[var(--app-pale)] px-3.5 py-2 md:top-2">
          <p className="mr-auto text-[13px] font-medium">{plural(chosen.length, 'person', 'people')} chosen</p>
          <Btn look="outline" disabled={actions.sending} onClick={() => void actions.sendSteps(chosen).then(() => setTicked([]))}>
            Send steps
          </Btn>
          {departments.length > 1 && (
            <Btn look="outline" onClick={() => setOpen({ what: 'move', people: chosen })}>
              Move
            </Btn>
          )}
          <Btn look="outline" onClick={() => void actions.download(chosen)}>
            Save as files
          </Btn>
          {isAdmin && (
            <Btn look="danger" onClick={() => void actions.remove(chosen).then((gone) => gone && setTicked([]))}>
              Remove
            </Btn>
          )}
        </div>
      )}
      <div className={CARD}>
        <div className={cn('hidden gap-4 border-b border-[#eceeee] px-4 py-2.5 text-[12px] text-[#6c7272] md:grid', grid)}>
          <Tickbox label="Choose everyone" on={all} onChange={(on) => setTicked(on ? people.map((p) => p.id) : [])} />
          <span>Person</span>
          {showDepartment && <span>Department</span>}
          <span>Signature</span>
          <span className="w-[128px]" />
        </div>
        <ul className="divide-y divide-[#eceeee]">
          {people.map((p) => {
            const department = departments.find((d) => d.id === p.departmentId);
            const done = p.status === 'installed';
            return (
              <li key={p.id} className={cn('grid grid-cols-[20px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3 md:gap-4', grid)}>
                <Tickbox label={`Choose ${p.fullName}`} on={ticked.includes(p.id)} onChange={(on) => setTicked((now) => (on ? [...now, p.id] : now.filter((t) => t !== p.id)))} />
                <div className="flex min-w-0 items-center gap-3">
                  <Face src={p.photoUrl} initials={initialsOf(p.fullName)} className="bg-[var(--app)]" />
                  <div className="min-w-0">
                    <p className="truncate text-[13.5px] font-medium leading-5">{p.fullName}</p>
                    <p className="truncate text-[12px] leading-4 text-[#6c7272]">{[p.jobTitle, p.email].filter(Boolean).join(' · ')}</p>
                  </div>
                </div>
                {showDepartment && <span className="truncate text-[13px] max-md:order-4 max-md:col-start-2">{department?.name}</span>}
                <span className="max-md:order-5 max-md:col-start-2" title={p.stepsSentAt && !p.installedAt ? `Steps sent ${dayMonth(p.stepsSentAt, timeZone)}` : undefined}>
                  <StatusChip person={p} />
                </span>
                <span className="flex items-center justify-end gap-1 md:w-[128px]">
                  <Btn
                    look="outline"
                    className="max-md:hidden"
                    disabled={actions.sending}
                    onClick={() => (done || p.status === 'waiting' ? setOpen({ what: 'view', people: [p] }) : void actions.sendSteps([p]))}
                  >
                    {done || p.status === 'waiting' ? 'View' : p.stepsSentAt ? 'Resend' : 'Send steps'}
                  </Btn>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <IconBtn label={`More for ${p.fullName}`}>
                        <Ellipsis className="h-4 w-4" />
                      </IconBtn>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <Item icon={<Eye />} onSelect={() => setOpen({ what: 'view', people: [p] })}>
                        See their signature
                      </Item>
                      <Item icon={<PenLine />} onSelect={() => setOpen({ what: 'edit', people: [p] })}>
                        Change their details
                      </Item>
                      {p.status !== 'waiting' && (
                        <Item icon={<Send />} onSelect={() => void actions.sendSteps([p])}>
                          Email them the steps
                        </Item>
                      )}
                      <Item icon={<Download />} onSelect={() => void actions.download([p])}>
                        Save it as a file
                      </Item>
                      {departments.length > 1 && (
                        <Item icon={<MoveRight />} onSelect={() => setOpen({ what: 'move', people: [p] })}>
                          Move to another department
                        </Item>
                      )}
                      {isAdmin && (
                        <Item icon={<Trash2 />} destructive onSelect={() => void actions.remove([p])}>
                          Remove
                        </Item>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </span>
              </li>
            );
          })}
        </ul>
      </div>
      {open?.what === 'view' && <ViewModal person={open.people[0]!} onClose={() => setOpen(null)} onEdit={() => setOpen({ what: 'edit', people: open.people })} />}
      {open?.what === 'edit' && <EditModal person={open.people[0]!} onClose={() => setOpen(null)} />}
      {open?.what === 'move' && (
        <MoveModal
          people={open.people}
          onClose={() => {
            setOpen(null);
            setTicked([]);
          }}
        />
      )}
    </>
  );
}

const Item = ({ icon, children, ...item }: { icon: ReactNode; children: ReactNode; destructive?: boolean; onSelect: () => void }) => (
  <DropdownMenuItem className="[&>svg]:h-4 [&>svg]:w-4" {...item}>
    {icon} {children}
  </DropdownMenuItem>
);

const Tickbox = ({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) => (
  <input type="checkbox" aria-label={label} checked={on} onChange={(e) => onChange(e.target.checked)} className="h-[18px] w-[18px] accent-[var(--app)]" />
);

function ViewModal({ person, onClose, onEdit }: { person: Person; onClose: () => void; onEdit: () => void }) {
  const { departments } = useSigkitt();
  const department = departments.find((d) => d.id === person.departmentId) ?? departments[0]!;
  const data = useMemo(() => drawnData(personContent(department.look, person), department.campaign), [department, person]);
  return (
    <Modal title={`${person.fullName}’s signature`} onClose={onClose} className="max-w-[700px]">
      <div className="p-5">
        <EmailFrame data={data} />
        {person.status === 'old-design' && (
          <Note tone="amber" className="mt-3">
            The design changed after they installed it, so their emails still show the earlier one.
          </Note>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <Btn look="outline" onClick={onEdit}>
            Change their details
          </Btn>
          <Btn look="app" onClick={onClose}>
            Done
          </Btn>
        </div>
      </div>
    </Modal>
  );
}

function EditModal({ person, onClose }: { person: Person; onClose: () => void }) {
  const trpc = useTRPC();
  const { brand } = useSigkitt();
  const { afterTeamChange } = useSigkittInvalidate();
  const upload = useUpload();
  const [d, setD] = useState({
    fullName: person.fullName,
    jobTitle: person.jobTitle ?? '',
    phone: person.phone ?? '',
    mobile: person.mobile ?? '',
    linkedin: person.linkedin ?? '',
    photoUrl: person.photoUrl ?? '',
  });
  const put = (part: Partial<typeof d>) => setD((now) => ({ ...now, ...part }));
  const save = useMutation(
    trpc.sigkitt.people.update.mutationOptions({
      onSuccess: async () => {
        await afterTeamChange();
        toast.success(person.installedAt ? `Saved. ${d.fullName} needs to copy their signature again to show it.` : 'Saved');
        onClose();
      },
      onError: (e) => toastError(e),
    }),
  );
  const long = d.jobTitle.length > JOB_TITLE_MAX;
  return (
    <Modal title={`${person.fullName}’s details`} onClose={onClose} className="max-w-[460px]" focusFirst="input[type=text]">
      <form
        className="space-y-4 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (d.fullName.trim() && !long) save.mutate({ brandId: brand.id, id: person.id, details: d });
        }}
      >
        <PictureField title="Photo" hint="Square · under 200 KB" kind="photo" url={d.photoUrl} upload={upload} onChange={(picture) => put({ photoUrl: picture?.url ?? '' })} />
        <Text type="text" label="Full name" maxLength={80} value={d.fullName} onChange={(e) => put({ fullName: e.target.value })} error={d.fullName.trim() ? undefined : 'They need a name. It’s the first line.'} />
        <Text
          label="Job title"
          maxLength={80}
          value={d.jobTitle}
          onChange={(e) => put({ jobTitle: e.target.value })}
          error={long ? `Keep it under ${JOB_TITLE_MAX} characters.` : undefined}
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Text label="Phone" type="tel" maxLength={40} value={d.phone} onChange={(e) => put({ phone: e.target.value })} />
          <Text label="Mobile" type="tel" maxLength={40} value={d.mobile} onChange={(e) => put({ mobile: e.target.value })} />
        </div>
        <Text label="LinkedIn" inputMode="url" value={d.linkedin} placeholder="linkedin.com/in/their-name" onChange={(e) => put({ linkedin: e.target.value })} />
        <div className="flex justify-end gap-2 pt-1">
          <Btn look="outline" onClick={onClose}>
            Cancel
          </Btn>
          <Btn type="submit" look="app" disabled={save.isPending || !d.fullName.trim() || long}>
            {save.isPending ? 'Saving…' : 'Save'}
          </Btn>
        </div>
      </form>
    </Modal>
  );
}

/** With `into` people are chosen here; otherwise the department is. */
export function MoveModal({ people, into, onClose }: { people: Person[]; into?: string; onClose: () => void }) {
  const trpc = useTRPC();
  const { brand, departments } = useSigkitt();
  const { afterTeamChange } = useSigkittInvalidate();
  const actions = usePeopleActions();
  const others = departments.filter((d) => d.id !== people[0]?.departmentId);
  const [to, setTo] = useState(into ?? others[0]?.id ?? departments[0]!.id);
  const [chosen, setChosen] = useState<string[]>(into ? [] : people.map((p) => p.id));
  const target = departments.find((d) => d.id === to)!;
  const move = useMutation(
    trpc.sigkitt.people.move.mutationOptions({
      onSuccess: async ({ moved, copyAgain }) => {
        await afterTeamChange();
        onClose();
        toast.success(`${plural(moved, 'person', 'people')} moved to ${target.name}`, {
          duration: 12_000,
          ...(copyAgain.length && {
            description: `${plural(copyAgain.length, 'person has', 'people have')} to copy the new design into their email.`,
            action: { label: 'Email the steps', onClick: () => void actions.sendSteps(people.filter((p) => copyAgain.includes(p.id))) },
          }),
        });
      },
      onError: (e) => toastError(e),
    }),
  );
  return (
    <Modal title={into ? `Move people to ${target.name}` : `Move ${people.length === 1 ? people[0]!.fullName : plural(people.length, 'person', 'people')}`} onClose={onClose} className="max-w-[420px]">
      <div className="p-5">
        {into ? (
          <ul className="max-h-[320px] divide-y divide-[#eceeee] overflow-y-auto rounded-[10px] border border-[#e2e4e5]">
            {people.map((p) => (
              <li key={p.id}>
                <label className="flex min-h-12 items-center gap-3 px-3.5 py-2 text-[13.5px]">
                  <Tickbox label={p.fullName} on={chosen.includes(p.id)} onChange={(on) => setChosen((now) => (on ? [...now, p.id] : now.filter((c) => c !== p.id)))} />
                  <span className="min-w-0 flex-1 truncate">{p.fullName}</span>
                  <span className="text-[12px] text-[#6c7272]">{departments.find((d) => d.id === p.departmentId)?.name}</span>
                </label>
              </li>
            ))}
          </ul>
        ) : (
          <Select label="Department" value={to} onChange={setTo} options={others.map((d) => ({ id: d.id, name: d.name }))} />
        )}
        <p className="mt-3 text-[12.5px] leading-[18px] text-[#6c7272]">They get the {target.name} design with their own details. Moving never adds a seat.</p>
        <div className="mt-5 flex justify-end gap-2">
          <Btn look="outline" onClick={onClose}>
            Cancel
          </Btn>
          <Btn look="app" disabled={!chosen.length || move.isPending} onClick={() => move.mutate({ brandId: brand.id, ids: chosen, departmentId: to })}>
            {move.isPending ? 'Moving…' : chosen.length > 1 ? `Move ${chosen.length} people` : 'Move'}
          </Btn>
        </div>
      </div>
    </Modal>
  );
}
