import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, LoaderCircle, X } from '@shared/components/icons';
import { useDebounced } from '@shared/hooks/use-debounced';
import { useTRPC } from '@shared/lib/trpc';
import { cn } from '@shared/lib/utils';
import { SLUG_MAX, SLUG_MIN, slugFormatIssue, slugify } from '@server/modules/short-links/slug-format';
import { useAddey } from '../addey';
import { SHORT_PREFIX, pageOf, shortDisplay, toAddress } from '../format';
import { Text } from '@shared/components/prodesk/page';

/* ── Where it goes ──────────────────────────────────────────────────────── */

export interface Destination {
  /** The full address, once there is one. */
  url: string | null;
  state: 'empty' | 'unfinished' | 'checking' | 'ok' | 'slow' | 'broken';
  reason?: string;
  suggestion?: string | null;
}

/** What we know about the page someone typed: is it an address, and does it open? */
export function useDestination(raw: string): Destination {
  const trpc = useTRPC();
  const { brand } = useAddey();
  const url = toAddress(raw);
  const settled = useDebounced(url, 800);
  const check = useQuery({
    ...trpc.addey.checkDestination.queryOptions({ brandId: brand.id, url: settled ?? '' }),
    enabled: !!settled,
    staleTime: 60_000,
    retry: false,
  });
  if (!url) return { url, state: raw.trim() ? 'unfinished' : 'empty' };
  // Not being able to check is our problem, not the page's.
  if (check.isError) return { url, state: 'ok' };
  if (settled !== url || !check.data) return { url, state: 'checking' };
  return check.data.state === 'broken'
    ? { url, state: 'broken', reason: check.data.reason, suggestion: check.data.suggestion }
    : { url, state: check.data.state };
}

export function DestinationField({
  label = 'Where should it go?',
  hint = 'You can change this any time. The QR code stays the same.',
  value,
  onChange,
  destination: d,
  autoFocus,
}: {
  label?: string;
  hint?: string;
  value: string;
  onChange: (raw: string) => void;
  destination: Destination;
  autoFocus?: boolean;
}) {
  const [left, setLeft] = useState(false);
  return (
    <div>
      <Text
        label={label}
        type="url"
        inputMode="url"
        autoComplete="off"
        autoFocus={autoFocus}
        spellCheck={false}
        value={value}
        onChange={(e) => {
          setLeft(false);
          onChange(e.target.value);
        }}
        onBlur={() => setLeft(true)}
        placeholder="https://harbourcafe.com.au/menu"
        error={
          d.state === 'broken'
            ? `We couldn’t open this page (${d.reason}). Check the address.`
            : d.state === 'unfinished' && left
              ? 'That isn’t a full web address yet.'
              : undefined
        }
        hint={d.state === 'slow' ? 'This page is slow to answer. Try it on your phone before you print.' : hint}
        end={<State busy={d.state === 'checking'} good={d.state === 'ok'} goodLabel="The page opens" />}
      />
      {d.suggestion && (
        <p className="mt-1.5 text-[12.5px]">
          Did you mean{' '}
          <button
            type="button"
            className="min-h-9 font-semibold text-[#0e7ca8] underline underline-offset-2 md:min-h-0"
            onClick={() => onChange(d.suggestion!)}
          >
            {pageOf(d.suggestion)}
          </button>
          ?
        </p>
      )}
    </div>
  );
}

function State({ busy, good, goodLabel }: { busy: boolean; good: boolean; goodLabel: string }) {
  if (busy) return <LoaderCircle className="h-4 w-4 animate-spin text-[#8a8f8f]" aria-label="Checking" />;
  return good ? <Check className="h-4 w-4 text-[#117a46]" strokeWidth={2.5} aria-label={goodLabel} /> : null;
}

/* ── The short link ─────────────────────────────────────────────────────── */

export interface ShortLink {
  /** What to save, once it's free to take. */
  slug: string | null;
  /** Shown in the field: typed, or made from the name. */
  shown: string;
  state: 'empty' | 'checking' | 'free' | 'taken' | 'bad';
  reason?: string;
  suggestions: string[];
}

/**
 * A short link made from the name until someone types their own (`typed` is null
 * till then). One made from the name steps aside by itself when it's taken.
 */
export function useShortLink(typed: string | null, name: string, current?: string): ShortLink {
  const trpc = useTRPC();
  const { brand } = useAddey();
  const made = slugify(name).slice(0, SLUG_MAX).replace(/-$/, '');
  const wanted = typed ?? (made.length >= SLUG_MIN ? made : '');
  const issue = wanted ? slugFormatIssue(wanted) : null;
  const settled = useDebounced(wanted, 400);
  const check = useQuery({
    ...trpc.shortLinks.checkSlug.queryOptions({ brandId: brand.id, slug: settled }),
    enabled: !!settled && settled !== current && !slugFormatIssue(settled),
  });

  if (!wanted) return { slug: null, shown: '', state: 'empty', suggestions: [] };
  if (wanted === current) return { slug: wanted, shown: wanted, state: 'free', suggestions: [] };
  if (issue) return { slug: null, shown: wanted, state: 'bad', reason: issue, suggestions: [] };
  if (settled !== wanted || !check.data) return { slug: null, shown: wanted, state: 'checking', suggestions: [] };
  if (check.data.available) return { slug: wanted, shown: wanted, state: 'free', suggestions: [] };
  const [next] = check.data.suggestions;
  if (typed === null && next) return { slug: next, shown: next, state: 'free', suggestions: [] };
  return { slug: null, shown: wanted, state: 'taken', suggestions: check.data.suggestions };
}

export function ShortLinkField({
  link,
  onChange,
  locked,
}: {
  link: ShortLink;
  onChange: (typed: string) => void;
  /** Why it can't change any more. */
  locked?: string;
}) {
  return (
    <div>
      <Text
        label="Short link"
        before={SHORT_PREFIX}
        value={link.shown}
        disabled={!!locked}
        autoCapitalize="none"
        autoComplete="off"
        spellCheck={false}
        maxLength={SLUG_MAX}
        onChange={(e) => onChange(e.target.value.toLowerCase().replace(/[\s_]+/g, '-'))}
        placeholder="spring-menu"
        error={
          link.state === 'taken'
            ? `${shortDisplay(link.shown)} is already taken.`
            : link.state === 'bad' && link.shown.length >= SLUG_MIN
              ? link.reason
              : undefined
        }
        hint={locked ?? `Letters, numbers and dashes only · ${SLUG_MIN}–${SLUG_MAX} characters.`}
        end={<State busy={link.state === 'checking'} good={link.state === 'free'} goodLabel="This short link is free" />}
      />
      {link.suggestions.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[12px] text-[#6c7272]">
          Free:
          {link.suggestions.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onChange(s)}
              className="h-9 rounded-full border border-[#bfe4f7] bg-[#eaf7fe] px-3 text-[12.5px] font-medium text-[#0b5c82] outline-none hover:bg-[#d9f1fd] focus-visible:ring-2 focus-visible:ring-[#121414] md:h-7"
            >
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Tags ───────────────────────────────────────────────────────────────── */

const MAX_TAGS = 10;

export function TagsField({ value, onChange }: { value: string[]; onChange: (tags: string[]) => void }) {
  const id = useId();
  const [draft, setDraft] = useState('');
  const add = () => {
    const tag = draft.trim().slice(0, 30);
    setDraft('');
    if (tag && !value.some((t) => t.toLowerCase() === tag.toLowerCase())) onChange([...value, tag]);
  };
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[12.5px] font-medium leading-4">
        Tags <span className="font-normal text-[#6c7272]">(optional)</span>
      </label>
      <div className="flex flex-wrap gap-1.5">
        {value.map((tag) => (
          <span key={tag} className="inline-flex h-9 items-center gap-1 rounded-full bg-[#ecedec] pl-3 pr-1 text-[12.5px] md:h-8">
            {tag}
            <button
              type="button"
              aria-label={`Remove ${tag}`}
              onClick={() => onChange(value.filter((t) => t !== tag))}
              className="grid h-7 w-7 place-items-center rounded-full outline-none hover:bg-[#dfe1e1] focus-visible:ring-2 focus-visible:ring-[#121414] md:h-6 md:w-6"
            >
              <X className="h-3 w-3" aria-hidden />
            </button>
          </span>
        ))}
        {value.length < MAX_TAGS && (
          <input
            id={id}
            value={draft}
            maxLength={30}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ',') {
                e.preventDefault();
                add();
              }
            }}
            onBlur={add}
            placeholder="Add a tag…"
            className={cn(
              'h-9 w-32 rounded-full border border-dashed border-[#c3c8c9] bg-transparent px-3 text-[16px] outline-none placeholder:text-[#8a8f8f] focus:border-solid focus:border-[#2fbdf5] md:h-8 md:text-[12.5px]',
            )}
          />
        )}
      </div>
    </div>
  );
}
