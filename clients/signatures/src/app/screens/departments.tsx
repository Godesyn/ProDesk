/** One brand, a design for each department. */
import { useState } from 'react';
import { Link, useLocation, useSearchParams } from 'wouter';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CopyPlus, Ellipsis, ExternalLink, PenLine, Plus, Star, Trash2 } from '@shared/components/icons';
import { toast } from 'sonner';
import { plural } from '@shared/lib/desk-format';
import { toastError } from '@shared/lib/errors';
import { useTRPC } from '@shared/lib/trpc';
import { cn } from '@shared/lib/utils';
import { TEMPLATES } from '@shared/signatures';
import { FloatingNew, PageHead, Select, Text } from '@shared/components/prodesk/page';
import { Btn, CARD, Chip, IconBtn, Modal, buttonClass } from '@shared/components/prodesk/ui';
import { useConfirm } from '@shared/components/ui/confirm-dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@shared/components/ui/dropdown-menu';
import { Thumb, drawnData } from '../parts/drawn';
import { useSigkitt, type Department } from '../sigkitt';
import { useSigkittInvalidate } from '../use-invalidate';
import { RenameModal } from './signatures';

/** Its design on someone who's in it, or on a made-up person while it's empty. */
export function departmentSample({ design, sample, campaign, name }: Department) {
  const person = sample ?? { fullName: 'Alex Johnson', jobTitle: name === 'Main' ? 'Manager' : name, email: 'alex@example.com', phone: '02 5550 0140', photoUrl: null };
  return drawnData(
    {
      ...design,
      fullName: person.fullName,
      jobTitle: person.jobTitle ?? '',
      email: person.email ?? '',
      phone: person.phone ?? '',
      photoUrl: person.photoUrl ?? '',
      showPhoto: !!person.photoUrl,
    },
    campaign,
  );
}

export function DepartmentsPage() {
  const { departments } = useSigkitt();
  const [params, setParams] = useSearchParams();
  const [making, setMaking] = useState<{ from?: string } | null>(() => (params.get('from') ? { from: `version:${params.get('from')}` } : params.has('new') ? {} : null));
  const close = () => {
    setMaking(null);
    if (params.size) setParams({}, { replace: true });
  };
  return (
    <>
      <PageHead title="Departments" sub="One brand, one set of campaigns, and a signature design for each department.">
        <Btn look="app" className="max-md:hidden" onClick={() => setMaking({})}>
          <Plus className="h-4 w-4" aria-hidden /> New department
        </Btn>
      </PageHead>
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {departments.map((d) => (
          <DepartmentCard key={d.id} department={d} onCopy={() => setMaking({ from: `department:${d.id}` })} />
        ))}
        <li>
          <button
            type="button"
            onClick={() => setMaking({})}
            className="flex h-full min-h-[200px] w-full flex-col items-center justify-center gap-2 rounded-[12px] border border-dashed border-[#cdbbe8] p-6 text-center outline-none hover:bg-[var(--app-pale)] focus-visible:ring-2 focus-visible:ring-[#121414]"
          >
            <Plus className="h-5 w-5 text-[var(--app)]" aria-hidden />
            <span className="text-[14px] font-semibold">New department</span>
            <span className="max-w-[230px] text-[12.5px] leading-[18px] text-[#6c7272]">Start blank, from a saved signature, or copy another department</span>
          </button>
        </li>
      </ul>
      <FloatingNew href="/departments?new" label="New department" />
      {making && <NewDepartmentModal start={making.from} onClose={close} />}
    </>
  );
}

function DepartmentCard({ department: d, onCopy }: { department: Department; onCopy: () => void }) {
  const trpc = useTRPC();
  const confirm = useConfirm();
  const { brand, departments } = useSigkitt();
  const { afterTeamChange } = useSigkittInvalidate();
  const openTeamPage = useTeamPage();
  const [renaming, setRenaming] = useState(false);
  const done = { onSuccess: afterTeamChange, onError: (e: unknown) => toastError(e) };
  const rename = useMutation(trpc.sigkitt.departments.rename.mutationOptions(done));
  const makeMain = useMutation(trpc.sigkitt.departments.makeMain.mutationOptions(done));
  const remove = useMutation(trpc.sigkitt.departments.remove.mutationOptions(done));
  const ids = { brandId: brand.id, departmentId: d.id };
  const template = TEMPLATES.find((t) => t.id === (d.design.template ?? 'classic'))!;
  return (
    <li className={cn(CARD, 'flex flex-col p-3')}>
      <Link href={`/departments/${d.id}`} aria-label={`Open ${d.name}`} className="block rounded-[8px] bg-[var(--app-pale)] p-3 outline-none focus-visible:ring-2 focus-visible:ring-[#121414]">
        <Thumb data={departmentSample(d)} width={460} className="h-[132px] rounded-[6px] bg-white" />
      </Link>
      <div className="mt-2.5 flex items-center gap-2 px-1">
        <p className="min-w-0 flex-1 truncate text-[14px] font-semibold">{d.name}</p>
        {d.isDefault && departments.length > 1 && <Chip>Default</Chip>}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconBtn label={`More for ${d.name}`}>
              <Ellipsis className="h-4 w-4" />
            </IconBtn>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setRenaming(true)}>
              <PenLine className="h-4 w-4" aria-hidden /> Rename
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onCopy}>
              <CopyPlus className="h-4 w-4" aria-hidden /> Copy to a new department
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void openTeamPage(d.id)}>
              <ExternalLink className="h-4 w-4" aria-hidden /> Copy the team page link
            </DropdownMenuItem>
            {!d.isDefault && (
              <DropdownMenuItem onSelect={() => makeMain.mutate(ids)}>
                <Star className="h-4 w-4" aria-hidden /> Make it the default
              </DropdownMenuItem>
            )}
            {!d.isDefault && (
              <DropdownMenuItem
                destructive
                onSelect={async () => {
                  const main = departments[0]!.name;
                  const sure = await confirm({
                    title: `Delete ${d.name}?`,
                    description: d.people
                      ? `${plural(d.people, 'person moves', 'people move')} to ${main} and get its design. Nobody loses their signature or their seat.`
                      : 'Its design is deleted too.',
                    confirmLabel: 'Delete',
                    destructive: true,
                  });
                  if (sure) remove.mutate(ids);
                }}
              >
                <Trash2 className="h-4 w-4" aria-hidden /> Delete
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="px-1">
        <p className="text-[12px] leading-4 text-[#6c7272]">
          {template.name} · {plural(d.people, 'person', 'people')}
          {d.people > d.waiting && ` · ${d.installed}/${d.people - d.waiting} installed`}
        </p>
        <div aria-hidden className="mt-2 h-1.5 rounded-full bg-[#eceeee]">
          <div className="h-full rounded-full bg-[var(--app)]" style={{ width: `${d.people > d.waiting ? (d.installed / (d.people - d.waiting)) * 100 : 0}%` }} />
        </div>
        {d.oldDesign > 0 && <p className="mt-1.5 text-[12px] text-[#8a5200]">{plural(d.oldDesign, 'person has', 'people have')} the old design</p>}
      </div>
      <div className="mt-auto flex gap-2 pt-3">
        <Link href={`/departments/${d.id}/design`} className={buttonClass('outline', 'flex-1')}>
          Edit design
        </Link>
        <Link href={`/departments/${d.id}`} className={buttonClass('outline', 'flex-1')}>
          People
        </Link>
      </div>
      {renaming && (
        <RenameModal
          name={d.name}
          maxLength={40}
          busy={rename.isPending}
          onClose={() => setRenaming(false)}
          onSave={(name) => rename.mutate({ ...ids, name }, { onSuccess: () => setRenaming(false) })}
        />
      )}
    </li>
  );
}

/** Puts the address of the public page with everyone's signature on the clipboard. Null = the whole brand. */
export function useTeamPage() {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const { brand } = useSigkitt();
  return async (departmentId: string | null) => {
    try {
      const { path } = await qc.fetchQuery(trpc.sigkitt.departments.teamPage.queryOptions({ brandId: brand.id, departmentId }));
      const url = window.location.origin + path;
      const open = { label: 'Open', onClick: () => window.open(url, '_blank', 'noopener') };
      try {
        await navigator.clipboard.writeText(url);
        toast.success('Link copied. Anyone with it can copy these signatures.', { action: open });
      } catch {
        toast(url, { action: open, duration: 20_000 });
      }
    } catch (e) {
      toastError(e);
    }
  };
}

function NewDepartmentModal({ start = 'blank', onClose }: { start?: string; onClose: () => void }) {
  const trpc = useTRPC();
  const [, navigate] = useLocation();
  const { brand, departments } = useSigkitt();
  const { afterTeamChange } = useSigkittInvalidate();
  const versions = useQuery(trpc.sigkitt.versions.list.queryOptions({ brandId: brand.id, everyone: true }));
  const [name, setName] = useState('');
  const [from, setFrom] = useState(start);
  const create = useMutation(
    trpc.sigkitt.departments.create.mutationOptions({
      onSuccess: async ({ id }) => {
        await afterTeamChange();
        navigate(`/departments/${id}/design`);
      },
      onError: (e) => toastError(e),
    }),
  );
  const [kind, id] = from.split(':') as ['blank' | 'department' | 'version', string | undefined];
  const saved = (versions.data ?? []).map((v) => ({ id: `version:${v.id}`, name: `${v.name}${v.mine ? '' : ` (${v.by ?? 'a teammate'})`}` }));
  return (
    <Modal title="New department" onClose={onClose} className="max-w-[420px]" focusFirst="input">
      <form
        className="space-y-4 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) create.mutate({ brandId: brand.id, name: name.trim(), from: kind === 'blank' ? null : { kind, id: id! } });
        }}
      >
        <Text label="Name" maxLength={40} value={name} placeholder="Kitchen" onChange={(e) => setName(e.target.value)} />
        <Select
          label="Start from"
          value={from}
          onChange={setFrom}
          hint="Only the design comes along, never anyone’s name or photo."
          options={[
            { id: 'blank', name: `Blank, with your ${brand.name} colours` },
            ...departments.map((d) => ({ id: `department:${d.id}`, name: `Copy of ${d.name}` })),
            ...(saved.length || !from.startsWith('version:') ? saved : [{ id: from, name: 'A saved signature' }]),
          ]}
        />
        <div className="flex justify-end gap-2 pt-1">
          <Btn look="outline" onClick={onClose}>
            Cancel
          </Btn>
          <Btn type="submit" look="app" disabled={!name.trim() || create.isPending}>
            {create.isPending ? 'Creating…' : 'Create and design it'}
          </Btn>
        </div>
      </form>
    </Modal>
  );
}
