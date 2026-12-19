/** Your own signatures: the versions you've saved, and the way in for someone who has none. */
import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Building2, ChevronRight, CopyPlus, Ellipsis, PenLine, Plus, Trash2 } from '@shared/components/icons';
import { EMAIL_APP_NAMES } from '@server/modules/signatures/install-status';
import { ago, plural } from '@shared/lib/desk-format';
import { toastError } from '@shared/lib/errors';
import { useTRPC } from '@shared/lib/trpc';
import { cn, formatNumber } from '@shared/lib/utils';
import { TEMPLATES } from '@shared/signatures';
import { FloatingNew, Note, PageHead, Stat, Text } from '@shared/components/prodesk/page';
import { Grey } from '@shared/components/prodesk/states';
import { Btn, CARD, Chip, IconBtn, Modal, Orb, buttonClass } from '@shared/components/prodesk/ui';
import { useConfirm } from '@shared/components/ui/confirm-dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@shared/components/ui/dropdown-menu';
import { Thumb, drawnData } from '../parts/drawn';
import { OldSaves } from '../parts/old-saves';
import { GenerateLink } from '../parts/pieces';
import { SmallError } from '../parts/states';
import { useSigkitt, type Version } from '../sigkitt';
import { useSigkittInvalidate } from '../use-invalidate';

export function SignaturesPage() {
  const { overview } = useSigkitt();
  return (
    <>
      <OldSaves />
      {overview.versions ? <Versions /> : <FirstTime />}
    </>
  );
}

/* ── The first one ──────────────────────────────────────────────────────── */

const STEPS = ['Choose a template', 'Pick your brand colours', 'Add your details', 'Preview and install'];

function FirstTime() {
  const { brand, overview, manages, price, free } = useSigkitt();
  return (
    <>
      <PageHead title="Signatures" sub={manages ? `Set up email signatures for ${brand.name}` : `Set up your ${brand.name} email signature`} />
      {overview.counts && (
        <div className="mb-5 grid grid-cols-3 gap-3">
          <Stat label="Signatures" value="0" />
          <Stat label="Installed" value={formatNumber(overview.counts.installed)} />
          <Stat label="Departments" value={formatNumber(overview.counts.departments)} />
        </div>
      )}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,340px)]">
        <section className={cn(CARD, 'p-5 md:p-6')}>
          <h2 className="text-[18px] font-semibold leading-6">Build your first signature</h2>
          <ol className="mt-4 divide-y divide-[#eceeee]">
            {STEPS.map((step, i) => (
              <li key={step} className="flex items-center gap-3 py-3 text-[14px]">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[var(--app-pale)] text-[12px] font-semibold text-[var(--app-text)]">{i + 1}</span>
                {step}
              </li>
            ))}
          </ol>
          <Link href="/new" className={buttonClass('app', 'mt-4 h-11 w-full md:h-11')}>
            Create your first signature <ChevronRight className="h-4 w-4" aria-hidden />
          </Link>
          <p className="mt-3 text-center text-[12px] text-[#6c7272]">
            About 3 minutes · free to design{manages && price && !free ? `, then ${price} a month for each person` : ''}
          </p>
        </section>
        <section className="flex flex-col items-center justify-center rounded-[14px] bg-[var(--app-pale)] p-6 text-center">
          <Orb tone="sigkitt" className="h-14 w-14" />
          <h2 className="mt-4 text-[16px] font-semibold">Generate with AI</h2>
          <p className="mt-1 max-w-[240px] text-[13px] leading-5 text-[#5b6060]">Describe it, and the Strategist designs 3 options from your brand.</p>
          <GenerateLink className="mt-4">Generate</GenerateLink>
        </section>
      </div>
    </>
  );
}

/* ── The versions you have ──────────────────────────────────────────────── */

function Versions() {
  const trpc = useTRPC();
  const { brand, overview, manages, mine, looks } = useSigkitt();
  const versions = useQuery(trpc.sigkitt.versions.list.queryOptions({ brandId: brand.id }));
  const live = versions.data?.find((v) => v.isLive);
  const left = overview.counts ? overview.counts.seats - overview.counts.installed : 0;
  // Their own signature leans on the department's design, so a change there is a change here.
  const newDesign = !!live && !!looks.me?.installedAt && !!mine.designChangedAt && mine.designChangedAt > looks.me.installedAt;
  return (
    <>
      <PageHead title="Signatures" sub="Versions you can switch back to.">
        <GenerateLink />
        <Link href="/new" className={buttonClass('app', 'max-md:hidden')}>
          <Plus className="h-4 w-4" aria-hidden /> New signature
        </Link>
      </PageHead>
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3">
        <Stat label="Signatures" value={formatNumber(overview.versions)} />
        <Stat label="Live" value={live ? 1 : 0} note={live?.installedApp ? `In ${EMAIL_APP_NAMES[live.installedApp as keyof typeof EMAIL_APP_NAMES]}` : 'Not installed yet'} />
        {overview.counts && (
          <Stat
            label="Your team"
            value={`${overview.counts.installed} of ${overview.counts.seats}`}
            note={overview.counts.seats ? 'have it installed' : overview.counts.waiting ? `${plural(overview.counts.waiting, 'person waits', 'people wait')} for a card` : 'Nobody added yet'}
            className="max-md:col-span-2"
          />
        )}
      </div>
      {live && (live.changedSince || newDesign) && (
        <Note
          tone="amber"
          className="mb-4"
          title={newDesign ? 'Your department has a new design' : 'You changed your live signature'}
          action={
            <Link href={`/signatures/${live.id}/install`} className={buttonClass('outline')}>
              Copy it again
            </Link>
          }
        >
          Your emails still show the earlier one until you paste it again.
        </Note>
      )}
      {versions.data ? (
        <>
          {live && <SaveCurrent version={live} />}
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {versions.data.map((version) => (
              <VersionCard key={version.id} version={version} />
            ))}
          </ul>
        </>
      ) : versions.isError ? (
        <SmallError what="your signatures" onRetry={() => void versions.refetch()} />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <Grey className="h-[260px]" />
          <Grey className="h-[260px]" />
        </div>
      )}
      {manages && (
        <Link
          href="/team"
          className="mt-6 flex min-h-14 items-center justify-between gap-3 rounded-[12px] bg-[var(--app-pale)] px-4 py-3 outline-none hover:brightness-[.98] focus-visible:ring-2 focus-visible:ring-[#121414]"
        >
          <span>
            <span className="block text-[13.5px] font-semibold">Get your team on brand</span>
            <span className="block text-[12.5px] text-[#5b6060]">
              {left > 0 ? `${plural(left, 'person hasn’t', 'people haven’t')} installed theirs yet. Send them the steps.` : 'Add people and they get their signature with install steps.'}
            </span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0" aria-hidden />
        </Link>
      )}
      <FloatingNew href="/new" label="New signature" />
    </>
  );
}

/** Keeps the one in use under a name, before it's changed. */
function SaveCurrent({ version }: { version: Version }) {
  const trpc = useTRPC();
  const { brand } = useSigkitt();
  const { afterVersionChange } = useSigkittInvalidate();
  const [name, setName] = useState('');
  const save = useMutation(
    trpc.sigkitt.versions.save.mutationOptions({
      onSuccess: async () => {
        await afterVersionChange();
        setName('');
      },
      onError: (e) => toastError(e),
    }),
  );
  return (
    <form
      className="mb-5 flex max-w-[460px] items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) save.mutate({ brandId: brand.id, name: name.trim(), content: version.content });
      }}
    >
      <Text label="Keep a copy of your live signature" className="min-w-0 flex-1" maxLength={80} value={name} placeholder="Name this version…" onChange={(e) => setName(e.target.value)} />
      <Btn type="submit" look="outline" className="h-11 md:h-10" disabled={!name.trim() || save.isPending}>
        Save current
      </Btn>
    </form>
  );
}

function VersionCard({ version }: { version: Version }) {
  const trpc = useTRPC();
  const [, navigate] = useLocation();
  const confirm = useConfirm();
  const { brand, mine, looks, timeZone, manages } = useSigkitt();
  const { afterVersionChange } = useSigkittInvalidate();
  const [renaming, setRenaming] = useState(false);
  const save = useMutation(trpc.sigkitt.versions.save.mutationOptions({ onSuccess: afterVersionChange, onError: (e) => toastError(e) }));
  const remove = useMutation(trpc.sigkitt.versions.remove.mutationOptions({ onSuccess: afterVersionChange, onError: (e) => toastError(e) }));
  const content = { ...mine.design, ...version.content, email: looks.user.email };
  const path = `/signatures/${version.id}`;
  const template = TEMPLATES.find((t) => t.id === (content.template ?? 'classic'))!;
  return (
    <li className={cn(CARD, 'flex flex-col p-3')}>
      <Link href={path} aria-label={`Edit ${version.name}`} className="block rounded-[8px] bg-[var(--app-pale)] p-3 outline-none focus-visible:ring-2 focus-visible:ring-[#121414]">
        <Thumb data={drawnData(content, mine.campaign)} width={460} className="h-[132px] rounded-[6px] bg-white" />
      </Link>
      <div className="mt-2.5 flex items-start gap-2 px-1">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-semibold leading-5">{version.name}</p>
          <p className="truncate text-[12px] leading-4 text-[#6c7272]">
            {ago(version.updatedAt, timeZone)} · {template.name}
          </p>
        </div>
        {version.isLive && <Chip tone="green">Live{version.installedApp ? ` · ${EMAIL_APP_NAMES[version.installedApp as keyof typeof EMAIL_APP_NAMES]}` : ''}</Chip>}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconBtn label={`More for ${version.name}`}>
              <Ellipsis className="h-4 w-4" />
            </IconBtn>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setRenaming(true)}>
              <PenLine className="h-4 w-4" aria-hidden /> Rename
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => save.mutate({ brandId: brand.id, name: `${version.name} copy`.slice(0, 80), content: version.content })}>
              <CopyPlus className="h-4 w-4" aria-hidden /> Make a copy
            </DropdownMenuItem>
            {manages && (
              <DropdownMenuItem onSelect={() => navigate(`/departments?from=${version.id}`)}>
                <Building2 className="h-4 w-4" aria-hidden /> Use for a new department
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              className="text-[#b42318]"
              onSelect={async () => {
                const sure = await confirm({
                  title: `Delete “${version.name}”?`,
                  description: version.isLive ? 'Your emails keep showing it, but you can’t change it here any more.' : 'It can’t be brought back.',
                  confirmLabel: 'Delete',
                  destructive: true,
                });
                if (sure) remove.mutate({ brandId: brand.id, id: version.id });
              }}
            >
              <Trash2 className="h-4 w-4" aria-hidden /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="mt-3 flex gap-2">
        <Link href={path} className={buttonClass('outline', 'flex-1')}>
          Edit
        </Link>
        <Link href={`${path}/install`} className={buttonClass(version.isLive ? 'outline' : 'app', 'flex-1')}>
          {version.isLive ? 'Add to another app' : 'Install'}
        </Link>
      </div>
      {renaming && (
        <RenameModal
          name={version.name}
          busy={save.isPending}
          onClose={() => setRenaming(false)}
          onSave={(name) => save.mutate({ brandId: brand.id, id: version.id, name }, { onSuccess: () => setRenaming(false) })}
        />
      )}
    </li>
  );
}

export function RenameModal({ name, busy, maxLength = 80, onClose, onSave }: { name: string; busy: boolean; maxLength?: number; onClose: () => void; onSave: (name: string) => void }) {
  const [text, setText] = useState(name);
  return (
    <Modal title="Rename" onClose={onClose} className="max-w-[400px]" focusFirst="input">
      <form
        className="p-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) onSave(text.trim());
        }}
      >
        <Text label="Name" maxLength={maxLength} value={text} onChange={(e) => setText(e.target.value)} />
        <div className="mt-5 flex justify-end gap-2">
          <Btn look="outline" onClick={onClose}>
            Cancel
          </Btn>
          <Btn type="submit" look="app" disabled={!text.trim() || busy}>
            {busy ? 'Saving…' : 'Save'}
          </Btn>
        </div>
      </form>
    </Modal>
  );
}
