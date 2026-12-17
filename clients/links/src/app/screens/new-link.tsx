import { useEffect, useState, type FormEvent } from 'react';
import { useLocation, useSearchParams } from 'wouter';
import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useTRPC } from '@shared/lib/trpc';
import { toastError } from '@shared/lib/errors';
import { cn } from '@shared/lib/utils';
import { Btn, CARD } from '@shared/components/prodesk/ui';
import type { QrConfig } from '@shared/components/prodesk/code-qr';
import { randomSlug } from '@server/modules/short-links/slug-format';
import { useAddey } from '../addey';
import { dropFirstCode, firstCode } from '../first-code';
import { bareUrl } from '../format';
import { useLinksInvalidate } from '../use-invalidate';
import { useGoLive } from '../parts/go-live';
import { DestinationField, ShortLinkField, TagsField, useDestination, useShortLink } from '../parts/link-fields';
import { Note, PageHead, Text } from '@shared/components/prodesk/page';
import { PhoneQrDesign, QrDesignCard } from '../parts/qr-designer';
import { SmallLoading } from '@shared/components/prodesk/states';
import { SmallError } from '../parts/states';
import { useAutosave } from '../parts/use-autosave';

/** What an unfinished link is kept as in Drafts. */
interface LinkDraft {
  url: string;
  name: string;
  /** Null = made from the name. */
  slug: string | null;
  tags: string[];
  qr: QrConfig;
}

/** Empty, or started from a draft (`?draft=`), another code (`?from=`), or what they made before signing up. */
export function NewLinkPage() {
  const trpc = useTRPC();
  const { brand } = useAddey();
  const [params] = useSearchParams();
  const draftId = params.get('draft');
  const fromId = params.get('from');
  const [first] = useState(firstCode);
  useEffect(dropFirstCode, []);
  const look = useQuery(trpc.shortLinks.defaultQrConfig.queryOptions({ brandId: brand.id }));
  const drafts = useQuery({ ...trpc.addey.drafts.queryOptions({ brandId: brand.id }), enabled: !!draftId });
  const from = useQuery({ ...trpc.shortLinks.byId.queryOptions({ id: fromId ?? '' }), enabled: !!fromId });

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
  const empty: LinkDraft = {
    url: params.get('url') ?? first?.url ?? '',
    name: '',
    slug: null,
    tags: [],
    qr: first?.qr ?? look.data ?? {},
  };
  const start: LinkDraft = draft
    ? { ...empty, ...(draft.content as Partial<LinkDraft>) }
    : from.data
      ? {
          ...empty,
          url: from.data.destinationUrl ?? '',
          name: `${from.data.nickname ?? from.data.slug} copy`,
          tags: from.data.tags,
          qr: from.data.qrConfig ?? {},
        }
      : empty;
  return <Form key={draftId ?? fromId ?? 'new'} start={start} draftId={draft?.id ?? null} isCopy={!!from.data} />;
}

function Form({ start, draftId, isCopy }: { start: LinkDraft; draftId: string | null; isCopy: boolean }) {
  const trpc = useTRPC();
  const { brand, price, free } = useAddey();
  const { afterLinkChange } = useLinksInvalidate();
  const { switchOn } = useGoLive();
  const [, navigate] = useLocation();
  const [form, setForm] = useState(start);
  const [spare] = useState(randomSlug);
  const set = (part: Partial<LinkDraft>) => setForm((f) => ({ ...f, ...part }));

  const destination = useDestination(form.url);
  const link = useShortLink(form.slug, form.name);
  const slug = link.slug ?? spare;
  const name = form.name.trim() || (destination.url ? bareUrl(destination.url).slice(0, 60) : '');
  const started = !!(form.url.trim() || form.name.trim());
  const keep = useAutosave(draftId, started ? { kind: 'link', name: name || 'Untitled link', content: { ...form } } : null);

  const create = useMutation(trpc.shortLinks.create.mutationOptions());
  const ready = !!destination.url && destination.state !== 'checking' && (link.state === 'free' || link.state === 'empty');
  const broken = destination.state === 'broken';

  const save = async (goLive: boolean) => {
    if (!destination.url) {
      // Nothing to point at yet, so it can't be a code. It can be a draft.
      await keep.flush();
      toast.success('Saved in your drafts');
      return navigate('/drafts');
    }
    try {
      const code = await create.mutateAsync({
        brandId: brand.id,
        slug,
        destinationUrl: destination.url,
        nickname: name,
        tags: form.tags,
        qrConfig: form.qr,
      });
      void keep.finish();
      afterLinkChange();
      navigate(`/links/${code.id}?made`, { replace: true });
      if (goLive) switchOn(code);
      else toast.success('Saved. It’s off until you switch it on.');
    } catch (e) {
      toastError(e);
    }
  };

  const cancel = () => {
    if (started) toast('Kept in your drafts', { action: { label: 'Throw away', onClick: () => void keep.finish() } });
    navigate('/');
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (ready && !broken) void save(true);
  };

  return (
    <form onSubmit={submit} noValidate>
      <PageHead title={isCopy ? 'Duplicate link' : 'New link'} sub="Free to build. You choose when it goes live.">
        {keep.saved && <span className="text-[12px] text-[#6c7272]">Saved in drafts</span>}
        <Btn look="outline" onClick={cancel}>
          Cancel
        </Btn>
      </PageHead>

      <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-[minmax(0,1fr)_320px] lg:grid-cols-[minmax(0,1fr)_360px]">
        <section className={cn(CARD, 'space-y-5 p-4 md:p-5')}>
          <DestinationField autoFocus={!start.url} value={form.url} onChange={(url) => set({ url })} destination={destination} />
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Text
              label="Name (only you see this)"
              value={form.name}
              maxLength={80}
              onChange={(e) => set({ name: e.target.value })}
              placeholder="Spring menu"
            />
            <ShortLinkField link={link} onChange={(typed) => set({ slug: typed || null })} />
          </div>
          <TagsField value={form.tags} onChange={(tags) => set({ tags })} />

          <PhoneQrDesign slug={slug} value={form.qr} onChange={(qr) => set({ qr })} />

          <Note>
            Saving keeps it as a draft, switched off. Switch it on when you’re ready to print
            {!free && price.link ? `: ${price.link} a month while it’s live.` : '.'}
          </Note>
          <div className="flex flex-wrap gap-2 max-md:flex-col-reverse">
            <Btn
              look="outline"
              className="max-md:h-11"
              disabled={create.isPending || !started || (!!destination.url && !ready)}
              onClick={() => void save(false)}
            >
              {broken ? 'Save anyway as draft' : 'Save draft'}
            </Btn>
            <Btn type="submit" look="app" className="max-md:h-11" disabled={create.isPending || !ready || broken}>
              {create.isPending ? 'Saving…' : broken ? 'Fix the link to continue' : 'Save & switch on'}
            </Btn>
          </div>
        </section>
        <QrDesignCard className="max-md:hidden" slug={link.slug} value={form.qr} onChange={(qr) => set({ qr })} />
      </div>
    </form>
  );
}
