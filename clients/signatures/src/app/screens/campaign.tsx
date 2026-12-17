/** Making a campaign, or changing one. */
import { useEffect, useState } from 'react';
import { Link, Redirect, useLocation } from 'wouter';
import { useMutation } from '@tanstack/react-query';
import { CircleCheck } from '@shared/components/icons';
import { toast } from 'sonner';
import type { SignatureData } from '@shared/signatures';
import { dayTime, plural } from '@shared/lib/desk-format';
import { toastError } from '@shared/lib/errors';
import { useTRPC } from '@shared/lib/trpc';
import { cn } from '@shared/lib/utils';
import { NOTE_LINK, Note, PageHead, Pick, Text } from '@shared/components/prodesk/page';
import { SmallLoading } from '@shared/components/prodesk/states';
import { Btn, Chip, Modal } from '@shared/components/prodesk/ui';
import { EMPTY_CAMPAIGN, clashesWith, draftOf, readDraft, stateChip, wrongCount, type CampaignDraft, type Wrong } from '../parts/campaign';
import { CampaignBanners } from '../parts/campaign-banners';
import { BackTo, COLUMNS } from '../parts/pieces';
import { EmailFrame } from '../parts/preview';
import { SmallError } from '../parts/states';
import { useSigkitt, type Campaign } from '../sigkitt';
import { useSigkittInvalidate } from '../use-invalidate';
import { useCampaigns } from './campaigns';
import { departmentSample } from './departments';

export function CampaignPage({ id }: { id?: string }) {
  const campaigns = useCampaigns();
  if (!campaigns.data) return campaigns.isError ? <SmallError what="this campaign" onRetry={() => void campaigns.refetch()} /> : <SmallLoading />;
  const campaign = campaigns.data.find((c) => c.id === id) ?? null;
  if (id && !campaign) return <Redirect to="/campaigns" replace />;
  return <CampaignForm was={campaign} all={campaigns.data} />;
}

/** What was typed, kept on this device until it's saved. */
function useKept(key: string, start: CampaignDraft) {
  const [value, setValue] = useState<CampaignDraft>(() => {
    try {
      return { ...start, ...JSON.parse(localStorage.getItem(key) ?? '{}') };
    } catch {
      return start;
    }
  });
  const changed = JSON.stringify(value) !== JSON.stringify(start);
  useEffect(() => {
    if (changed) localStorage.setItem(key, JSON.stringify(value));
    else localStorage.removeItem(key);
  }, [key, value, changed]);
  return { value, setValue, changed, forget: () => localStorage.removeItem(key) };
}

function CampaignForm({ was, all }: { was: Campaign | null; all: Campaign[] }) {
  const trpc = useTRPC();
  const [, navigate] = useLocation();
  const { brand, departments, timeZone } = useSigkitt();
  const { afterCampaignChange } = useSigkittInvalidate();
  const [start] = useState(() => (was ? draftOf(was, timeZone) : EMPTY_CAMPAIGN));
  const { value: d, setValue, changed, forget } = useKept(`sigkitt:campaign:${brand.id}:${was?.id ?? 'new'}`, start);
  const [kept, setKept] = useState(changed);
  const put = (part: Partial<CampaignDraft>) => setValue((now) => ({ ...now, ...part }));
  /** Which button was pressed: a draft may be half done. */
  const [tried, setTried] = useState<'draft' | 'live' | null>(null);
  const [shown, setShown] = useState<string | null>(null);
  const [started, setStarted] = useState(false);

  const isDraft = !was || was.isDraft;
  const { startsAt, endsAt, typos, toGoLive, input } = readDraft(d, timeZone, was);
  const wrong: Wrong = tried === 'live' ? toGoLive : tried === 'draft' ? typos : { links: [] };
  const problems = wrongCount(wrong);
  const save = useMutation(trpc.sigkitt.campaigns.save.mutationOptions({ onError: (e) => toastError(e) }));
  const submit = async (draft: boolean) => {
    setTried(draft ? 'draft' : 'live');
    if (wrongCount(draft ? typos : toGoLive)) return;
    try {
      await save.mutateAsync({ ...input, brandId: brand.id, id: was?.id, draft });
    } catch {
      return;
    }
    forget();
    if (!draft && isDraft) return setStarted(true);
    await afterCampaignChange();
    toast.success(draft ? 'Draft saved' : 'Changes saved');
    navigate('/campaigns');
  };

  const reached = departments.filter((x) => !d.departmentIds || d.departmentIds.includes(x.id));
  const without = reached.filter((x) => x.design.campaignBanner === false);
  const clashes = clashesWith({ id: was?.id, startsAt, endsAt, departmentIds: input.departmentIds }, all);
  const banner = d.banners.find((b) => b.key === shown) ?? d.banners[0];
  const example = reached[0] ?? departments[0]!;
  const preview = departmentSample({
    ...example,
    design: { ...example.design, campaignBanner: true },
    campaign: banner ? { id: '', name: d.name, endsAt: null, imageUrl: banner.imageUrl, linkUrl: null } : null,
  });
  const later = !!startsAt && startsAt > new Date();
  const chip = was && stateChip(was, timeZone);
  const stuck = tried === 'live' && problems > 0;

  return (
    <>
      <BackTo href="/campaigns">All campaigns</BackTo>
      <PageHead
        title={was?.name ?? 'New campaign'}
        sub={d.banners.length > 1 ? 'The banners take turns, a different one each day.' : 'It switches on and off by itself, under everyone’s signature.'}
        chip={chip && <Chip tone={chip.tone}>{chip.name}</Chip>}
      />
      {kept && (
        <Note
          className="mb-4"
          title="We kept what you hadn’t saved"
          action={
            <button
              type="button"
              className={NOTE_LINK}
              onClick={() => {
                setValue(start);
                setKept(false);
              }}
            >
              Start over
            </button>
          }
        />
      )}
      {problems > 0 && (
        <Note tone="red" className="mb-4" title={`Fix ${plural(problems, 'thing')} first`}>
          {[wrong.name, wrong.link, wrong.ends, wrong.departments, wrong.banners, wrong.links.length > 0 && 'A banner’s own link isn’t a full web address.']
            .filter(Boolean)
            .join(' ')}
        </Note>
      )}
      <div className={COLUMNS}>
        <div className="min-w-0 space-y-5">
          <Text label="Name" maxLength={80} value={d.name} placeholder="Spring menu" error={wrong.name} onChange={(e) => put({ name: e.target.value })} />
          <Text
            label="Where a click goes"
            inputMode="url"
            value={d.link}
            placeholder="harbourcafe.com/menu"
            error={wrong.link}
            hint="Empty goes to your website."
            onChange={(e) => put({ link: e.target.value })}
          />
          <div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Text label="Starts" type="datetime-local" value={d.starts} hint="Empty starts straight away." onChange={(e) => put({ starts: e.target.value.slice(0, 16) })} />
              <Text
                label="Ends"
                type="datetime-local"
                value={d.ends}
                error={wrong.ends}
                hint="Empty runs until you switch it off."
                onChange={(e) => put({ ends: e.target.value.slice(0, 16) })}
              />
            </div>
            <p className="mt-1.5 text-[12px] text-[#6c7272]">Times are in {timeZone.replace(/_/g, ' ')}, your brand’s time zone.</p>
          </div>
          {departments.length > 1 && <WhichDepartments value={d.departmentIds} error={wrong.departments} onChange={(departmentIds) => put({ departmentIds })} />}
          <CampaignBanners
            banners={d.banners}
            wrongLinks={wrong.links}
            error={wrong.banners}
            name={d.name}
            shown={banner?.key}
            onShow={setShown}
            onChange={(change) => setValue((now) => ({ ...now, banners: change(now.banners) }))}
          />
          {d.banners.length > 1 && (
            <div>
              <p className="mb-1.5 text-[12.5px] font-medium">Which one shows</p>
              <Pick
                label="Which one shows"
                value={d.rotationMode}
                onChange={(rotationMode) => put({ rotationMode })}
                options={[
                  { id: 'sequential', name: 'In order' },
                  { id: 'random', name: 'Random' },
                ]}
              />
              <p className="mt-1.5 text-[12px] text-[#6c7272]">
                {d.rotationMode === 'random' ? 'Each person gets one by chance, and another the day after.' : 'Everyone shows the same one, and the next one the day after.'}
              </p>
            </div>
          )}
          {clashes.map(({ campaign, wins }) => (
            <Note key={campaign.id} tone="amber" title={`${campaign.name} is on at the same time`}>
              Only one banner shows at once, and the one that started last wins. {wins ? `${campaign.name} takes over when it starts.` : 'This one takes over when it starts.'}
            </Note>
          ))}
          {without.length > 0 && (
            <Note
              tone="amber"
              title={`${without.map((x) => x.name).join(', ')} won’t show it`}
              action={
                <Link href={`/departments/${without[0]!.id}/design/banner`} className={NOTE_LINK}>
                  Change the design
                </Link>
              }
            >
              Campaign banners are switched off in {without.length === 1 ? 'its' : 'their'} design.
            </Note>
          )}
        </div>
        <aside aria-label="Preview" className="h-fit rounded-[14px] bg-[var(--app-pale)] p-4 lg:sticky lg:top-4">
          <p className="mb-3 text-[12.5px] font-medium">How your team’s emails look</p>
          <EmailFrame data={preview} />
          {!banner && <p className="mt-2 text-[12px] text-[#5b6060]">Add a banner to see it under the signature.</p>}
        </aside>
      </div>
      <div className="sticky bottom-0 z-10 -mx-4 mt-6 flex flex-wrap justify-end gap-2 border-t border-[#eceeee] bg-white px-4 py-3 md:static md:mx-0 md:border-0 md:px-0">
        {isDraft && (
          <Btn look="outline" className="max-md:h-11 max-md:flex-1" disabled={save.isPending} onClick={() => void submit(true)}>
            Save as draft
          </Btn>
        )}
        <Btn look="app" className="max-md:h-11 max-md:flex-1" disabled={save.isPending || (!isDraft && !changed) || stuck} onClick={() => void submit(false)}>
          {save.isPending ? 'Saving…' : stuck ? `Fix ${plural(problems, 'thing')} first` : !isDraft ? 'Save changes' : later ? 'Schedule campaign' : 'Start it now'}
        </Btn>
      </div>
      {started && (
        <Started
          name={input.name}
          startsAt={later ? startsAt : null}
          departmentIds={input.departmentIds}
          preview={preview}
          onClose={() => {
            void afterCampaignChange();
            navigate('/campaigns');
          }}
        />
      )}
    </>
  );
}

function WhichDepartments({ value, error, onChange }: { value: string[] | null; error?: string; onChange: (ids: string[] | null) => void }) {
  const { departments } = useSigkitt();
  return (
    <div>
      <p className="mb-1.5 text-[12.5px] font-medium">Show it in</p>
      <Pick
        label="Show it in"
        value={value ? 'some' : 'all'}
        onChange={(v) => onChange(v === 'all' ? null : [])}
        options={[
          { id: 'all', name: 'All departments' },
          { id: 'some', name: 'Choose…' },
        ]}
      />
      {value && (
        <div className="mt-2 flex flex-wrap gap-2">
          {departments.map((d) => {
            const on = value.includes(d.id);
            return (
              <label
                key={d.id}
                className={cn('flex min-h-10 cursor-pointer items-center gap-2 rounded-[8px] border px-3 text-[13px]', on ? 'border-[var(--app)] bg-[var(--app-pale)]' : 'border-[#dcdfe0]')}
              >
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[var(--app)]"
                  checked={on}
                  onChange={() => onChange(on ? value.filter((id) => id !== d.id) : [...value, d.id])}
                />
                {d.name}
                <span className="text-[12px] text-[#6c7272]">{plural(d.people, 'person', 'people')}</span>
              </label>
            );
          })}
        </div>
      )}
      {error && <p className="mt-1.5 text-[12px] text-[#b42318]">{error}</p>}
    </div>
  );
}

/** After it's been switched on for the first time. */
function Started({
  name,
  startsAt,
  departmentIds,
  preview,
  onClose,
}: {
  name: string;
  /** Null = it's on now. */
  startsAt: Date | null;
  departmentIds: string[] | null;
  preview: SignatureData;
  onClose: () => void;
}) {
  const { departments, timeZone } = useSigkitt();
  const [looking, setLooking] = useState(false);
  const reached = departments.filter((d) => !departmentIds || departmentIds.includes(d.id));
  // Those waiting for a card don't have a signature out yet.
  const people = reached.reduce((sum, d) => sum + d.people - d.waiting, 0);
  const todo = people - reached.reduce((sum, d) => sum + d.installed, 0);
  const title = startsAt ? `${name} is scheduled` : `${name} is live`;
  const where = departmentIds ? ` in ${reached.map((d) => d.name).join(', ')}` : '';
  return (
    <Modal title={title} onClose={onClose} className={looking ? 'max-w-[640px]' : 'max-w-[420px]'} bare>
      <div className="p-6 text-center">
        <CircleCheck className="mx-auto h-10 w-10 text-[#117a46]" strokeWidth={1.6} aria-hidden />
        <h2 className="mt-3 text-[18px] font-semibold leading-6">{title}</h2>
        <p className="mt-1.5 text-[13.5px] leading-5 text-[#5b6060]">
          {startsAt ? `It starts ${dayTime(startsAt, timeZone)} and shows` : 'It shows'} under every signature{where}: {plural(people, 'person', 'people')}. Nobody has to install
          anything again.
        </p>
        {todo > 0 && (
          <p className="mt-2 text-[12.5px] leading-[18px] text-[#8a5200]">
            {plural(todo, 'person hasn’t', 'people haven’t')} installed their signature yet, so their emails won’t show it.
          </p>
        )}
        {looking && <EmailFrame data={preview} className="mt-4 text-left" />}
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {!looking && (
            <Btn look="outline" onClick={() => setLooking(true)}>
              Preview in an email
            </Btn>
          )}
          <Btn look="app" onClick={onClose}>
            See all campaigns
          </Btn>
        </div>
      </div>
    </Modal>
  );
}
