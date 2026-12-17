import { useState } from 'react';
import { useLocation } from 'wouter';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowUpRight, Check, Clock3, LoaderCircle, Plus, Users } from '@shared/components/icons';
import { toast } from 'sonner';
import { useDebounced } from '@shared/hooks/use-debounced';
import { signOut, useCurrentUser } from '@shared/auth/auth-context';
import { useCrossAppOpen } from '@shared/auth/use-cross-app';
import { useConfirm } from '@shared/components/ui/confirm-dialog';
import { CodeQr, type QrConfig } from '@shared/components/prodesk/code-qr';
import { LINK, Note, PageHead, Pick, Section, SwitchRow, Text } from '@shared/components/prodesk/page';
import { SmallLoading } from '@shared/components/prodesk/states';
import { InviteModal, TeamList } from '@shared/components/prodesk/team';
import { Btn, CARD, Chip, EYEBROW, Face, Switch, initialsOf } from '@shared/components/prodesk/ui';
import { getErrorMessage } from '@shared/lib/errors';
import { PRODESK_ORIGINS } from '@shared/lib/origins';
import { useTRPC, useTRPCClient } from '@shared/lib/trpc';
import { cn } from '@shared/lib/utils';
import type { RouterInputs, RouterOutputs } from '@server/trpc/router';
import { PARKING_DAYS } from '@server/modules/short-links/code-state';
import { useAddey } from '../addey';
import { SHORT_PREFIX, bareUrl, toAddress } from '../format';
import { useLinksContext } from '../use-context';
import { useLinksInvalidate } from '../use-invalidate';
import { DotStylePick, QrDesignModal } from '../parts/qr-designer';
import { RemoveAddey } from '../parts/remove-addey';
import { SmallError } from '../parts/states';

const TABS = [
  { id: 'general', name: 'General' },
  { id: 'team', name: 'Team' },
  { id: 'domain', name: 'Domain' },
  { id: 'notifications', name: 'Notifications' },
] as const;
type Tab = (typeof TABS)[number]['id'];

type Saved = RouterOutputs['addey']['settings'];
/** Everything on these screens that can be changed, as it's typed. */
interface Form
  extends Pick<
    Saved,
    'qrConfig' | 'brandedPausedPage' | 'emailCampaignSwitch' | 'emailDestinationDown' | 'emailMilestones' | 'emailWeeklySummary' | 'emailEditors'
  > {
  name: string;
  pausedWebsite: string;
  pausedPhone: string;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function SettingsPage({ tab: asked }: { tab?: string }) {
  const trpc = useTRPC();
  const { brand } = useAddey();
  const settings = useQuery(trpc.addey.settings.queryOptions({ brandId: brand.id }));
  if (settings.isError) return <SmallError what="your settings" onRetry={() => void settings.refetch()} />;
  if (!settings.data) return <SmallLoading />;
  return <Settings saved={settings.data} asked={asked} />;
}

function Settings({ saved, asked }: { saved: Saved; asked?: string }) {
  const client = useTRPCClient();
  const { brand, overview, canEdit } = useAddey();
  const { afterBrandChange } = useLinksInvalidate();
  const [, navigate] = useLocation();
  const managesTeam = overview.role === 'Admin';
  const tabs = TABS.filter((t) => t.id !== 'team' || managesTeam);
  const tab: Tab = tabs.find((t) => t.id === asked)?.id ?? 'general';

  const before: Form = {
    ...saved,
    name: brand.name,
    pausedWebsite: saved.pausedWebsite ? bareUrl(saved.pausedWebsite) : '',
    pausedPhone: saved.pausedPhone ?? '',
  };
  // Only what was touched, so a change made elsewhere meanwhile isn't undone.
  const [edits, setEdits] = useState<Partial<Form>>({});
  const form = { ...before, ...edits };
  const set = (part: Partial<Form>) => {
    setEdits((e) => ({ ...e, ...part }));
    save.reset();
  };
  const changed = (Object.keys(edits) as (keyof Form)[]).filter((k) => !same(form[k], before[k]));

  const website = form.pausedWebsite.trim();
  const phone = form.pausedPhone.trim();
  const name = useNameCheck(form.name, before.name);
  const problems = {
    name: name.problem,
    website: website && !toAddress(website) ? 'That isn’t a full web address.' : undefined,
    phone: phone && (!/^[+\d()\s.-]+$/.test(phone) || phone.length < 3) ? 'That isn’t a phone number.' : undefined,
  };
  const stuck = !!(problems.name || problems.website || problems.phone) || name.checking;

  const save = useMutation({
    mutationFn: async () => {
      const has = (key: keyof Form) => changed.includes(key);
      if (has('name')) await client.brands.update.mutate({ brandId: brand.id, businessName: form.name.trim() });
      if (has('qrConfig')) await client.shortLinks.setDefaultQrConfig.mutate({ brandId: brand.id, qrConfig: form.qrConfig });
      const rest: Omit<RouterInputs['addey']['saveSettings'], 'brandId'> = {
        ...(has('pausedWebsite') && { pausedWebsite: website ? toAddress(website) : null }),
        ...(has('pausedPhone') && { pausedPhone: phone || null }),
      };
      for (const key of SWITCHES) if (has(key)) rest[key] = form[key];
      if (Object.keys(rest).length) await client.addey.saveSettings.mutate({ brandId: brand.id, ...rest });
    },
    onSuccess: () => {
      toast.success('Changes saved');
      setEdits({});
    },
    // Even half a save changed something.
    onSettled: afterBrandChange,
  });

  const [inviting, setInviting] = useState(false);
  /** People who may only look see the same screens, locked. */
  const fields = { form, set, saved, locked: !canEdit || save.isPending };
  const savable = tab === 'general' || tab === 'notifications';

  return (
    <>
      <PageHead
        title="Settings"
        sub={canEdit ? `Defaults for every new link in ${brand.name}.` : `How ${brand.name} uses Addey. Its editors and admins can change this.`}
      >
        {tab === 'team' && (
          <Btn look={changed.length ? 'outline' : 'app'} onClick={() => setInviting(true)}>
            <Plus className="h-4 w-4" aria-hidden /> Invite people
          </Btn>
        )}
        {canEdit && (savable || changed.length > 0) && (
          <Btn look="app" disabled={!changed.length || stuck || save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? 'Saving…' : 'Save changes'}
          </Btn>
        )}
      </PageHead>
      <Pick label="Settings" value={tab} options={tabs} onChange={(id) => navigate(`/settings/${id}`, { replace: true })} className="mb-4" />
      {save.isError && (
        <Note tone="red" className="mb-4" title="That didn’t save">
          {getErrorMessage(save.error)}
        </Note>
      )}
      {tab === 'general' && <General {...fields} problems={problems} checkingName={name.checking} />}
      {tab === 'domain' && <Domain website={saved.brandWebsite} />}
      {tab === 'notifications' && <Notifications {...fields} />}
      {tab === 'team' && <Team onInvite={() => setInviting(true)} />}
      {inviting && <InviteModal brand={brand} app="addey" onClose={() => setInviting(false)} />}
    </>
  );
}

const SWITCHES = [
  'brandedPausedPage',
  'emailCampaignSwitch',
  'emailDestinationDown',
  'emailMilestones',
  'emailWeeklySummary',
  'emailEditors',
] as const;

/** Business names are used once across ProDesk, so say early when one is taken. */
function useNameCheck(typed: string, current: string) {
  const trpc = useTRPC();
  const { brand } = useAddey();
  const name = typed.trim();
  const isNew = name.toLowerCase() !== current.trim().toLowerCase();
  const settled = useDebounced(name, 400);
  const check = useQuery({
    ...trpc.brands.checkBusinessName.queryOptions({ businessName: settled, excludeBrandId: brand.id }),
    enabled: isNew && settled.length > 1,
  });
  if (!name) return { checking: false, problem: 'Your business needs a name.' };
  if (!isNew || check.isError) return { checking: false, problem: undefined };
  if (name.length < 2) return { checking: false, problem: 'Use 2 letters or more.' };
  if (settled !== name || !check.data) return { checking: true, problem: undefined };
  return { checking: false, problem: check.data.available ? undefined : (check.data.reason ?? 'Another business already uses this name.') };
}

interface Fields {
  form: Form;
  set: (part: Partial<Form>) => void;
  saved: Saved;
  locked: boolean;
}

/* ── General ────────────────────────────────────────────────────────────── */

function General({
  form,
  set,
  saved,
  locked,
  problems,
  checkingName,
}: Fields & { problems: { name?: string; website?: string; phone?: string }; checkingName: boolean }) {
  const { overview } = useAddey();
  const { data: user } = useCurrentUser();
  const confirm = useConfirm();
  const [designing, setDesigning] = useState(false);
  const [removing, setRemoving] = useState(false);

  const askSignOut = async () => {
    const sure = await confirm({ title: 'Sign out?', description: 'You’ll need to log in again to get back in.', confirmLabel: 'Sign out' });
    if (sure) void signOut();
  };

  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
      <fieldset disabled={locked} className="min-w-0 space-y-4">
        <Section title="Default QR style" sub="Used for new links and lists. You can still change each code.">
          <div className="flex flex-wrap items-center gap-5">
            <CodeQr slug="your-link" config={form.qrConfig} size={104} className="rounded-[8px]" />
            <div className="min-w-[200px] flex-1 space-y-3">
              <DotStylePick value={form.qrConfig} onChange={(qrConfig: QrConfig) => set({ qrConfig })} />
              <Btn look="outline" onClick={() => setDesigning(true)}>
                Colours, logo and frame
              </Btn>
            </div>
          </div>
        </Section>

        <Section title="Short-link domain" sub="What every short link starts with.">
          <DomainRows website={saved.brandWebsite} />
        </Section>

        <Section title="Parked codes" sub={`Codes that stay off for ${PARKING_DAYS} days are deleted. Until then, people who scan one see a “paused” page.`}>
          <SwitchRow
            title="Show your name and buttons on the paused page"
            note="Off shows a plain page without your business on it."
            on={form.brandedPausedPage}
            onChange={(brandedPausedPage) => set({ brandedPausedPage })}
          />
          {form.brandedPausedPage && (
            <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Text
                label="Website button"
                inputMode="url"
                value={form.pausedWebsite}
                onChange={(e) => set({ pausedWebsite: e.target.value })}
                error={problems.website}
                hint={saved.brandWebsite ? 'Empty uses your brand’s website.' : undefined}
                placeholder={saved.brandWebsite ? bareUrl(saved.brandWebsite) : 'harbourcafe.com'}
              />
              <Text
                label="Phone button"
                type="tel"
                maxLength={30}
                value={form.pausedPhone}
                onChange={(e) => set({ pausedPhone: e.target.value })}
                error={problems.phone}
                hint={saved.brandPhone ? 'Empty uses your brand’s phone number.' : undefined}
                placeholder={saved.brandPhone ?? '+61 2 5550 1234'}
              />
            </div>
          )}
        </Section>

        <Section title="Your business">
          <Text
            label="Business name"
            value={form.name}
            maxLength={80}
            disabled={!overview.isOwner}
            onChange={(e) => set({ name: e.target.value })}
            error={problems.name}
            hint={overview.isOwner ? 'Shown on the paused page and in emails to your team.' : 'Only the owner can change this.'}
            end={checkingName && <LoaderCircle className="h-4 w-4 animate-spin text-[#6c7272]" aria-label="Checking the name" />}
          />
        </Section>
      </fieldset>

      <div className="space-y-4">
        <Section title="Paused page preview">
          <PausedPreview
            name={form.name.trim()}
            branded={form.brandedPausedPage}
            website={problems.website ? '' : form.pausedWebsite.trim() || saved.brandWebsite || ''}
            phone={problems.phone ? '' : form.pausedPhone.trim() || saved.brandPhone || ''}
          />
        </Section>

        <Section title="Your account" sub={user?.email}>
          <Btn look="outline" onClick={() => void askSignOut()}>
            Sign out
          </Btn>
        </Section>

        {overview.isOwner && (
          <Section title="Remove Addey" sub="Takes Addey off this brand and switches its live codes off.">
            <Btn look="danger" onClick={() => setRemoving(true)}>
              Remove Addey…
            </Btn>
          </Section>
        )}
      </div>

      {designing && (
        <QrDesignModal slug="your-link" value={form.qrConfig} onChange={(qrConfig) => set({ qrConfig })} onClose={() => setDesigning(false)} />
      )}
      {removing && <RemoveAddey onClose={() => setRemoving(false)} />}
    </div>
  );
}

/** The page the redirector shows for a code that's off, small. Keep the words in step with its pages.ts. */
function PausedPreview({ name, branded, website, phone }: { name: string; branded: boolean; website: string; phone: string }) {
  const { activeBrand } = useLinksContext();
  const logo = activeBrand?.logoUrl;
  const buttons = branded ? [website && `Visit ${bareUrl(website).split('/')[0]}`, phone && `Call ${phone}`].filter(Boolean) : [];
  return (
    <div className="rounded-[10px] bg-[#f5f6f6] p-4 text-center">
      <div className="rounded-[12px] bg-white px-4 py-5">
        {branded && (
          <div className="mb-4 flex flex-col items-center gap-2 text-[12px] font-semibold">
            <Face
              src={logo}
              initials={initialsOf(name)[0] ?? '?'}
              className={cn('h-10 w-10 rounded-[9px] text-[16px]', logo ? 'bg-white' : 'bg-[#121414]')}
            />
            <span className="max-w-full truncate">{name}</span>
          </div>
        )}
        <Clock3 className="mx-auto h-5 w-5 text-[#6c7272]" aria-hidden />
        <p className="mt-2 text-[14.5px] font-semibold leading-5">This link is taking a short break</p>
        <p className="mt-1 text-[12px] leading-[17px] text-[#4b4f4f]">
          {branded ? name : 'The owner'} will switch it back on soon.{buttons.length > 0 && ' In the meantime:'}
        </p>
        {buttons.map((label, i) => (
          <p
            key={label}
            className={cn(
              'mt-1.5 truncate rounded-[8px] border px-3 py-2 text-[12px] font-medium',
              i === 0 ? 'mt-3 border-[#121414] bg-[#121414] text-white' : 'border-[#dcdfe0]',
            )}
          >
            {label}
          </p>
        ))}
      </div>
      <p className="mt-3 text-[11px] text-[#5b6060]">QR by Addey · part of ProDesk</p>
    </div>
  );
}

/* ── Domain ─────────────────────────────────────────────────────────────── */

/** Where a brand's own address would live: "links.harbourcafe.com.au". */
const ownDomain = (website: string | null) => `links.${(website && bareUrl(website).split('/')[0]) || 'yourbusiness.com'}`;

function DomainRows({ website }: { website: string | null }) {
  const row = 'flex min-h-11 items-center justify-between gap-3 rounded-[8px] border border-[#e2e4e5] px-3 py-2 text-[13.5px]';
  return (
    <div className="space-y-2">
      <div className={row}>
        <span className="truncate font-medium">{SHORT_PREFIX}</span>
        <Chip tone="green">In use</Chip>
      </div>
      <div className={cn(row, 'border-dashed bg-[#fafbfb] text-[#5b6060]')}>
        <span className="truncate">{ownDomain(website)}/</span>
        <Chip>Coming soon</Chip>
      </div>
    </div>
  );
}

function Domain({ website }: { website: string | null }) {
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
      <Section title="Short-link domain" sub="What every short link starts with.">
        <DomainRows website={website} />
      </Section>
      <Section title="Your own domain" aside={<Chip>Coming soon</Chip>} sub="Short links on your own web address instead of ours.">
        <p className={cn(EYEBROW, 'mb-1')}>A link would look like</p>
        <p className="break-all text-[15px] font-semibold">{ownDomain(website)}/menu</p>
        <ul className="mt-4 space-y-2 text-[13px] leading-[18px] text-[#4b4f4f]">
          {[
            `Codes you print today keep working: ${SHORT_PREFIX} links never stop.`,
            'You’ll choose which links use your own address.',
            'We’ll tell you here when it’s ready. There’s nothing to set up now.',
          ].map((line) => (
            <li key={line} className="flex gap-2">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#117a46]" aria-hidden /> {line}
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}

/* ── Notifications ──────────────────────────────────────────────────────── */

function Notifications({ form, set, saved, locked }: Fields) {
  const { timeZone } = useAddey();
  return (
    <fieldset disabled={locked} className="grid grid-cols-1 min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="space-y-4">
        <Section title="Email me when…">
          <div className="-my-2.5 divide-y divide-[#f0f2f2]">
            <SwitchRow
              title="A campaign switches window"
              note="For example, when “Shop window” moves from Summer sale to New season."
              on={form.emailCampaignSwitch}
              onChange={(emailCampaignSwitch) => set({ emailCampaignSwitch })}
            />
            <SwitchRow
              title="A destination stops loading"
              note="So you know before your customers do."
              on={form.emailDestinationDown}
              onChange={(emailDestinationDown) => set({ emailDestinationDown })}
            />
            <SwitchRow
              title="A code hits a click milestone"
              note="100, 1,000 and 10,000 clicks."
              on={form.emailMilestones}
              onChange={(emailMilestones) => set({ emailMilestones })}
            />
          </div>
        </Section>
        <section className={cn(CARD, 'px-5 py-2.5')}>
          <SwitchRow
            title="Weekly summary"
            note={`Clicks, top codes and what’s coming up. Every Monday at 9:00, ${timeZone.replace(/_/g, ' ')} time.`}
            on={form.emailWeeklySummary}
            onChange={(emailWeeklySummary) => set({ emailWeeklySummary })}
          />
        </section>
      </div>
      <Section title="Who gets these emails">
        <div className="flex items-center gap-3">
          <Face initials={initialsOf(saved.ownerEmail ?? 'Owner')} />
          <div className="min-w-0 flex-1">
            <p className="text-[13.5px] font-medium leading-5">The owner</p>
            <p className="truncate text-[12px] leading-4 text-[#5b6060]">{saved.ownerEmail}</p>
          </div>
          <span className="text-[12px] text-[#5b6060]">Always</span>
        </div>
        <div className="mt-2 flex items-center gap-3">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#e3f4fd] text-[#0e7ca8]">
            <Users className="h-4 w-4" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[13.5px] font-medium leading-5">Editors ({saved.editors})</p>
            <p className="text-[12px] leading-4 text-[#5b6060]">Everyone who can change codes</p>
          </div>
          <Switch on={form.emailEditors} onChange={(emailEditors) => set({ emailEditors })} label="Email editors too" />
        </div>
        <Note className="mt-4">Alerts also show up in your ProDesk Inbox, even when email is off.</Note>
      </Section>
    </fieldset>
  );
}

/* ── Team ───────────────────────────────────────────────────────────────── */

function Team({ onInvite }: { onInvite: () => void }) {
  const { brand, overview } = useAddey();
  const openCrossApp = useCrossAppOpen();
  return (
    <>
      <TeamList brand={brand} app="addey" onInvite={onInvite} />
      <p className="mt-4 text-[12.5px] leading-[18px] text-[#5b6060]">
        Your team is shared across ProDesk apps. Only admins and {overview.ownerFirstName ?? 'the owner'} can see billing.{' '}
        <button type="button" className={cn(LINK, 'inline-flex items-center gap-0.5')} onClick={() => void openCrossApp(PRODESK_ORIGINS.dashboard, '/settings/team')}>
          See everyone in ProDesk <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
        </button>
      </p>
    </>
  );
}
