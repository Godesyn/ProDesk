import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useLocation, useSearchParams } from 'wouter';
import { useMutation, useQueries, useQuery } from '@tanstack/react-query';
import { Check, CircleCheck, CircleDollarSign, Info, LoaderCircle, TriangleAlert } from '@shared/components/icons';
import { toast } from 'sonner';
import { useTRPC } from '@shared/lib/trpc';
import { toastError } from '@shared/lib/errors';
import { cn } from '@shared/lib/utils';
import { Btn, CARD } from '@shared/components/prodesk/ui';
import { CodeQr, type QrConfig } from '@shared/components/prodesk/code-qr';
import { gapsBetween } from '@server/modules/short-links/campaign-schedule';
import { randomSlug } from '@server/modules/short-links/slug-format';
import { qrRisks } from '@server/modules/short-links/qr-scan';
import { useAddey } from '../addey';
import { dayMonth, dayTime, pageOf, plural, shortDisplay, toAddress } from '../format';
import { useLinksInvalidate } from '../use-invalidate';
import { useGoLive } from '../parts/go-live';
import { ShortLinkField, TagsField, useShortLink, type ShortLink } from '../parts/link-fields';
import { LINK, Note, PageHead, Row, Text } from '@shared/components/prodesk/page';
import { PhoneQrDesign, QrDesignCard } from '../parts/qr-designer';
import { EMPTY_SCHEDULE, dated, isOver, scheduleIssue, scheduleOf, toSave, windowName, type Schedule } from '../parts/schedule';
import { ScheduleEditor } from '../parts/schedule-editor';
import { SchedulePreview, WindowRows } from '../parts/schedule-view';
import { SmallLoading } from '@shared/components/prodesk/states';
import { SmallError } from '../parts/states';
import { useAutosave } from '../parts/use-autosave';

/** What an unfinished campaign is kept as in Drafts. */
export interface CampaignDraft extends Schedule {
  name: string;
  /** Null = made from the name. */
  slug: string | null;
  tags: string[];
  qr: QrConfig;
}

const STEPS = ['Basics', 'Schedule', 'Review'] as const;

/** Empty, or started from a draft (`?draft=`) or another campaign (`?from=`). */
export function NewCampaignPage() {
  const trpc = useTRPC();
  const { brand, timeZone } = useAddey();
  const [params] = useSearchParams();
  const draftId = params.get('draft');
  const fromId = params.get('from');
  const look = useQuery(trpc.shortLinks.defaultQrConfig.queryOptions({ brandId: brand.id }));
  const drafts = useQuery({ ...trpc.addey.drafts.queryOptions({ brandId: brand.id }), enabled: !!draftId });
  const from = useQuery({ ...trpc.linkCampaigns.byId.queryOptions({ id: fromId ?? '' }), enabled: !!fromId });

  if (look.isError || drafts.isError || from.isError) {
    return (
      <SmallError
        what="this page"
        onRetry={() => {
          void look.refetch();
          if (draftId) void drafts.refetch();
          if (fromId) void from.refetch();
        }}
      />
    );
  }
  if (look.isPending || (draftId && drafts.isPending) || (fromId && from.isPending)) return <SmallLoading />;

  const draft = drafts.data?.unfinished.find((d) => d.id === draftId);
  let start: CampaignDraft = { name: '', slug: null, tags: [], qr: look.data ?? {}, ...EMPTY_SCHEDULE };
  if (draft) start = { ...start, ...(draft.content as Partial<CampaignDraft>) };
  else if (from.data) {
    const { windows, between } = scheduleOf(from.data, timeZone);
    start = {
      name: `${from.data.nickname ?? from.data.slug} copy`,
      slug: null,
      tags: from.data.tags,
      qr: from.data.qrConfig ?? {},
      between,
      // Its own windows, not the other campaign's, and only what's still to come.
      windows: dated(windows, timeZone)
        .filter((w) => !isOver(w))
        .map(({ id: _id, was: _was, startsAt: _starts, endsAt: _ends, ...w }) => ({ ...w, key: crypto.randomUUID() })),
    };
  }
  return <Form key={draftId ?? fromId ?? 'new'} start={start} draftId={draft?.id ?? null} isCopy={!!from.data} />;
}

function Form({ start, draftId, isCopy }: { start: CampaignDraft; draftId: string | null; isCopy: boolean }) {
  const trpc = useTRPC();
  const { brand, timeZone, price, free } = useAddey();
  const { afterCampaignChange } = useLinksInvalidate();
  const { switchOn } = useGoLive();
  const [, navigate] = useLocation();
  const [params, setParams] = useSearchParams();
  const [form, setForm] = useState(start);
  const [spare] = useState(randomSlug);
  const [tried, setTried] = useState(false);
  const set = (part: Partial<CampaignDraft>) => setForm((f) => ({ ...f, ...part }));

  const link = useShortLink(form.slug, form.name);
  const slug = link.slug ?? spare;
  const name = form.name.trim();
  const started = !!(name || form.windows.length || form.between.url.trim() || form.between.text.trim());
  const keep = useAutosave(draftId, started ? { kind: 'campaign', name: name || 'Untitled campaign', content: { ...form } } : null);

  const basics = !name ? 'Give your campaign a name.' : link.state === 'taken' || link.state === 'bad' ? 'Pick another short link.' : null;
  const schedule = scheduleIssue(form);
  // The step is in the address, so Back goes back one. Never past what's missing.
  const step = basics ? 1 : schedule ? Math.min(2, stepIn(params)) : stepIn(params);
  const put = (to: number, replace: boolean) =>
    setParams(
      (old) => {
        const next = new URLSearchParams(old);
        next.set('step', String(to));
        return next;
      },
      { replace },
    );
  const go = (to: number) => {
    setTried(false);
    put(to, false);
  };
  const asked = stepIn(params);
  useEffect(() => {
    // Otherwise filling in what's missing would jump ahead mid-word.
    if (asked !== step) put(step, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked, step]);
  const top = useRef<HTMLDivElement>(null);
  const shown = useRef(step);
  useEffect(() => {
    if (shown.current === step) return;
    shown.current = step;
    top.current?.scrollIntoView();
    top.current?.focus();
  }, [step]);

  const create = useMutation(trpc.linkCampaigns.create.mutationOptions());
  const busy = create.isPending || link.state === 'checking';
  const save = async (goLive: boolean) => {
    const { windows, ...between } = toSave(form, timeZone);
    try {
      const campaign = await create.mutateAsync({
        brandId: brand.id,
        slug,
        nickname: name,
        tags: form.tags,
        qrConfig: form.qr,
        windows: windows.map(({ id: _id, ...w }) => w),
        ...between,
      });
      void keep.finish();
      afterCampaignChange();
      navigate(`/campaigns/${campaign.id}?made`, { replace: true });
      if (goLive) switchOn(campaign);
      else toast.success('Saved. It’s off until you switch it on.');
    } catch (e) {
      toastError(e);
    }
  };

  const issue = step === 1 ? basics : step === 2 ? schedule : null;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (issue) return setTried(true);
    if (step < 3) go(step + 1);
    else void save(true);
  };
  const cancel = () => {
    if (started) toast('Kept in your drafts', { action: { label: 'Throw away', onClick: () => void keep.finish() } });
    navigate('/campaigns');
  };

  const cost = free ? 'Free during the beta' : price.campaign ? `${price.campaign} a month while it’s live (includes its code)` : null;
  const back = step > 1 && (
    <Btn look="outline" className="max-md:h-11" onClick={() => go(step - 1)}>
      Back
    </Btn>
  );

  return (
    <div ref={top} tabIndex={-1} className="outline-none">
      <PageHead title={isCopy ? 'Duplicate campaign' : 'New campaign'} sub={`Step ${step} of 3 · ${STEPS[step - 1]}`}>
        {keep.saved && <span className="text-[12px] text-[#6c7272]">Saved in drafts</span>}
        <Btn look="outline" onClick={cancel}>
          Cancel
        </Btn>
      </PageHead>
      <Progress step={step} onGo={go} />

      {/* Not a form: windows are added in a form of their own. */}
      {step === 1 && (
        <form onSubmit={submit} noValidate className={SIDE_BY_SIDE}>
          <section className={cn(CARD, 'space-y-5 p-4 md:p-5')}>
            <Text
              label="Campaign name (only you see this)"
              autoFocus
              value={form.name}
              maxLength={80}
              onChange={(e) => set({ name: e.target.value })}
              placeholder="Shop window, all year"
              error={tried && !name ? basics : undefined}
            />
            <ShortLinkField link={link} onChange={(typed) => set({ slug: typed || null })} />
            <TagsField value={form.tags} onChange={(tags) => set({ tags })} />
            <PhoneQrDesign slug={slug} value={form.qr} onChange={(qr) => set({ qr })} />
            <Note>One printed code for the whole year. Next, you choose which page it opens and when.</Note>
            <div className="flex justify-end gap-2 max-md:flex-col-reverse">
              <Btn type="submit" look="app" className="max-md:h-11" disabled={busy}>
                Next: schedule
              </Btn>
            </div>
          </section>
          <QrDesignCard className="max-md:hidden" slug={link.slug} value={form.qr} onChange={(qr) => set({ qr })} />
        </form>
      )}

      {step === 2 && (
        <div className={SIDE_BY_SIDE}>
          <ScheduleEditor value={form} onChange={set} />
          <div className="space-y-4 md:sticky md:top-5">
            <SchedulePreview slug={slug} qrConfig={form.qr} schedule={form} />
            {cost && <p className="text-[12.5px] leading-[18px] text-[#5b6060]">{cost}.</p>}
            {tried && issue && <Note tone="amber">{issue}</Note>}
            <form onSubmit={submit} className="flex gap-2 max-md:flex-col-reverse md:[&>*]:flex-1">
              {back}
              <Btn type="submit" look="app" className="max-md:h-11">
                Next: review
              </Btn>
            </form>
          </div>
        </div>
      )}

      {step === 3 && (
        <form onSubmit={submit} className={SIDE_BY_SIDE}>
          <div className="space-y-5">
            <section className={cn(CARD, 'p-4 md:p-5')}>
              <div className="mb-1 flex items-center justify-between gap-3">
                <h2 className="text-[15px] font-semibold">Schedule</h2>
                <button type="button" className={cn(LINK, 'min-h-9 text-[13px]')} onClick={() => go(2)}>
                  Edit schedule
                </button>
              </div>
              <WindowRows schedule={form} />
            </section>
            <FinalChecks draft={form} />
          </div>
          <div className="space-y-4">
            <Summary draft={form} slug={slug} link={link} />
            <div className="grid gap-2">
              <Btn type="submit" look="app" className="h-11" disabled={busy}>
                {create.isPending ? 'Saving…' : 'Launch campaign'}
              </Btn>
              <Btn look="outline" className="max-md:h-11" disabled={busy} onClick={() => void save(false)}>
                Save and launch later
              </Btn>
              {back}
            </div>
            <p className="text-center text-[12px] leading-[17px] text-[#6c7272]">
              You can edit the schedule after launch. The printed QR never changes.
            </p>
          </div>
        </form>
      )}
    </div>
  );
}

const SIDE_BY_SIDE = 'grid grid-cols-1 items-start gap-5 md:grid-cols-[minmax(0,1fr)_320px] lg:grid-cols-[minmax(0,1fr)_360px]';

const stepIn = (params: URLSearchParams) => Math.min(3, Math.max(1, Math.trunc(Number(params.get('step'))) || 1));

function Progress({ step, onGo }: { step: number; onGo: (step: number) => void }) {
  return (
    <ol className="mb-6 grid grid-cols-3 gap-2">
      {STEPS.map((name, i) => {
        const n = i + 1;
        const done = n < step;
        return (
          <li key={name} aria-current={n === step ? 'step' : undefined}>
            <button
              type="button"
              disabled={!done}
              onClick={() => onGo(n)}
              className="group w-full text-left outline-none focus-visible:ring-2 focus-visible:ring-[#121414] focus-visible:ring-offset-2"
            >
              <span className={cn('block h-1 rounded-full', n <= step ? 'bg-[#2fbdf5]' : 'bg-[#e2e4e5]')} />
              <span
                className={cn(
                  'flex min-h-9 items-center gap-1 text-[12.5px] md:min-h-7',
                  n === step ? 'font-semibold' : 'text-[#6c7272]',
                  done && 'group-hover:underline',
                )}
              >
                {done && <Check className="h-3.5 w-3.5 text-[#117a46]" strokeWidth={2.5} aria-label="Done:" />}
                {name}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/** What could go wrong once it's printed. None of it stops a launch. */
function FinalChecks({ draft }: { draft: CampaignDraft }) {
  const trpc = useTRPC();
  const { brand, timeZone, price, free, overview, seesMoney } = useAddey();
  const windows = dated(draft.windows, timeZone);
  const places = [
    ...windows.map((w) => ({ name: windowName(w), url: toAddress(w.url)! })),
    ...(draft.between.mode === 'url' ? [{ name: 'The fallback', url: toAddress(draft.between.url)! }] : []),
  ];
  const urls = [...new Set(places.map((p) => p.url))];
  const checks = useQueries({
    queries: urls.map((url) => ({
      ...trpc.addey.checkDestination.queryOptions({ brandId: brand.id, url }),
      staleTime: 60_000,
      retry: false,
    })),
  });
  const bad = urls.flatMap((url, i) => {
    const result = checks[i]!.data;
    return result?.state === 'broken' ? [{ url, reason: result.reason, names: places.filter((p) => p.url === url).map((p) => p.name) }] : [];
  });
  const gaps = gapsBetween(windows);
  const over = windows.filter((w) => isOver(w));
  const twins = urls.map((url) => windows.filter((w) => toAddress(w.url) === url)).filter((same) => same.length > 1);
  const { blocking } = qrRisks(draft.qr);

  return (
    <section className={cn(CARD, 'p-4 md:p-5')} aria-live="polite">
      <h2 className="mb-2 text-[15px] font-semibold">Final checks</h2>
      <ul className="space-y-2.5 text-[13px] leading-5">
        {checks.some((c) => c.isLoading) ? (
          <Line tone="busy">Checking that every page opens…</Line>
        ) : bad.length === 0 ? (
          <Line tone="good">{urls.length === 1 ? 'The page opens' : `All ${urls.length} pages open`}</Line>
        ) : (
          bad.map((b) => (
            <Line key={b.url} tone="warn">
              <b className="font-semibold">{b.names.join(' and ')}</b>: {pageOf(b.url)} isn’t opening ({b.reason}). You can still launch, but fix it before{' '}
              {b.names.length > 1 ? 'they show' : 'it shows'}.
            </Line>
          ))
        )}
        {over.map((w) => (
          <Line key={w.key} tone="warn">
            <b className="font-semibold">{windowName(w)}</b> is already over, so nobody will see it.
          </Line>
        ))}
        {gaps.length === 0 ? (
          <Line tone="good">No gaps or overlaps between windows</Line>
        ) : (
          gaps.map((g) => (
            <Line key={g.startsAt.getTime()} tone="info">
              Nothing is scheduled {dayTime(g.startsAt, timeZone)} – {dayTime(g.endsAt, timeZone)}, so people see your fallback.
            </Line>
          ))
        )}
        {twins.length === 0 ? (
          <Line tone="good">Every window has its own page</Line>
        ) : (
          twins.map((same) => (
            <Line key={same[0]!.key} tone="warn">
              {same.map(windowName).join(' and ')} open the same page. Fine if you meant it.
            </Line>
          ))
        )}
        {blocking ? (
          <Line tone="warn">Phones may not scan this QR. Pick darker colours in step 1.</Line>
        ) : (
          <Line tone="info">Print it at 2 cm or larger so it scans reliably</Line>
        )}
        {!free && price.campaign && (
          <Line tone="money">
            {price.campaign} a month while it’s live
            {overview.nextInvoiceOn && seesMoney && ` · first charge on your ${dayMonth(overview.nextInvoiceOn, timeZone)} invoice`}
          </Line>
        )}
      </ul>
    </section>
  );
}

const LINE = {
  good: { icon: CircleCheck, mark: 'text-[#117a46]' },
  warn: { icon: TriangleAlert, mark: 'text-[#b45309]' },
  info: { icon: Info, mark: 'text-[#0e7ca8]' },
  money: { icon: CircleDollarSign, mark: 'text-[#4b4f4f]' },
  busy: { icon: LoaderCircle, mark: 'animate-spin text-[#8a8f8f]' },
};

function Line({ tone, children }: { tone: keyof typeof LINE; children: ReactNode }) {
  const { icon: Icon, mark } = LINE[tone];
  return (
    <li className="flex gap-2.5">
      <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', mark)} aria-hidden />
      <span className="min-w-0 break-words">{children}</span>
    </li>
  );
}

function Summary({ draft, slug, link }: { draft: CampaignDraft; slug: string; link: ShortLink }) {
  const { timeZone, price, free, entitlement, overview, seesMoney } = useAddey();
  const windows = dated(draft.windows, timeZone);
  const last = windows.reduce((a, b) => (b.endsAt > a.endsAt ? b : a));
  return (
    <section aria-label="Summary" className={cn(CARD, 'p-4')}>
      <div className="flex items-center gap-3">
        <CodeQr slug={slug} config={draft.qr} size={72} />
        <div className="min-w-0">
          <p className="break-words text-[14px] font-semibold leading-5">{draft.name.trim()}</p>
          <p className="break-all text-[12.5px] leading-[18px] text-[#0e7ca8]">{link.state === 'checking' ? 'Checking the short link…' : shortDisplay(slug)}</p>
        </div>
      </div>
      <dl className="mt-3 divide-y divide-[#eceeee]">
        <Row label="Windows">{plural(windows.length, 'window')} + fallback</Row>
        <Row label="Runs">
          {dayMonth(windows[0]!.startsAt, timeZone)} → {dayMonth(last.endsAt, timeZone)}
        </Row>
        <Row label="Cost">{free ? 'Free during the beta' : price.campaign ? `${price.campaign} a month while live` : '—'}</Row>
        {!free && (
          <Row label="First charge">
            {!entitlement.entitled
              ? 'When you switch it on'
              : overview.nextInvoiceOn && seesMoney
                ? `${dayMonth(overview.nextInvoiceOn, timeZone)} invoice`
                : 'On the next invoice'}
          </Row>
        )}
      </dl>
    </section>
  );
}
