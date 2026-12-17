import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown } from '@shared/components/icons';
import { SOCIAL_NAMES } from '@server/modules/signatures/link-names';
import type { SignatureContent, SocialKey } from '@server/modules/signatures/content';
import { coloredSvgDataUri } from '@shared/signatures';
import { PRODESK_ORIGINS, originUrl } from '@shared/lib/origins';
import { useTRPC } from '@shared/lib/trpc';
import { cn } from '@shared/lib/utils';
import { Pick, Select } from '@shared/components/prodesk/page';
import { BrandTile, CARD, Switch, initialsOf } from '@shared/components/prodesk/ui';
import { SectionScreen } from '../../parts/pieces';
import { useStudio, valueOf } from '../../parts/studio';
import { UrlField } from './extras';

type Group = 'social' | 'reviews' | 'ordering';

const NETWORKS: { key: SocialKey; group: Group; example: string; rare?: boolean }[] = [
  { key: 'linkedin', group: 'social', example: 'linkedin.com/in/your-name' },
  { key: 'instagram', group: 'social', example: 'instagram.com/harbourcafe' },
  { key: 'facebook', group: 'social', example: 'facebook.com/harbourcafe' },
  { key: 'twitter', group: 'social', example: 'x.com/harbourcafe' },
  { key: 'youtube', group: 'social', example: 'youtube.com/@harbourcafe' },
  { key: 'tiktok', group: 'social', example: 'tiktok.com/@harbourcafe' },
  { key: 'googleReviews', group: 'reviews', example: 'g.page/r/…/review' },
  { key: 'googleMaps', group: 'reviews', example: 'maps.app.goo.gl/…' },
  { key: 'trustpilot', group: 'reviews', example: 'trustpilot.com/review/harbourcafe.com.au' },
  { key: 'tripadvisor', group: 'reviews', example: 'tripadvisor.com/Restaurant_Review-…' },
  { key: 'uberEats', group: 'ordering', example: 'ubereats.com/store/harbour-cafe' },
  { key: 'deliveroo', group: 'ordering', example: 'deliveroo.com/menu/harbour-cafe' },
  { key: 'github', group: 'social', example: 'github.com/harbourcafe', rare: true },
  { key: 'spotify', group: 'social', example: 'open.spotify.com/playlist/…', rare: true },
  { key: 'pinterest', group: 'social', example: 'pinterest.com/harbourcafe', rare: true },
  { key: 'expedia', group: 'reviews', example: 'expedia.com/…', rare: true },
  { key: 'rss', group: 'social', example: 'harbourcafe.com.au/feed', rare: true },
  { key: 'amazon', group: 'ordering', example: 'amazon.com/stores/…', rare: true },
  { key: 'websiteLink', group: 'social', example: 'gifts.harbourcafe.com.au', rare: true },
];

export function SocialSection() {
  const { content, set } = useStudio();
  const [group, setGroup] = useState<'all' | Group>('all');
  const [opened, setOpened] = useState<SocialKey[]>([]);
  const [more, setMore] = useState(false);

  const inGroup = NETWORKS.filter((n) => group === 'all' || n.group === group);
  const isOn = (key: SocialKey) => !!content[key] || opened.includes(key);
  const hidden = inGroup.filter((n) => n.rare && !isOn(n.key));
  const shown = more || group !== 'all' ? inGroup : inGroup.filter((n) => !hidden.includes(n));

  return (
    <SectionScreen title="Socials & reviews" sub="19 networks and review sites. Turn on the ones to show.">
      <Pick
        label="Which kind"
        value={group}
        onChange={setGroup}
        options={[
          { id: 'all', name: 'All' },
          { id: 'social', name: 'Social' },
          { id: 'reviews', name: 'Reviews' },
          { id: 'ordering', name: 'Ordering' },
        ]}
      />
      <ul className={cn(CARD, 'divide-y divide-[#eceeee]')}>
        {shown.map(({ key, example }) => {
          const on = isOn(key);
          return (
            <li key={key} className="px-4 py-2.5">
              <div className="flex items-center gap-3">
                <img src={coloredSvgDataUri(key, on ? '#6d3bb0' : '#8a8f8f')} alt="" className="h-[18px] w-[18px] shrink-0" />
                <span className="flex-1 text-[13.5px] font-medium">{SOCIAL_NAMES[key]}</span>
                <Switch
                  label={SOCIAL_NAMES[key]}
                  on={on}
                  onChange={(next) => {
                    setOpened((now) => (next ? [...now, key] : now.filter((k) => k !== key)));
                    if (!next && content[key]) set({ [key]: '' } as SignatureContent);
                  }}
                />
              </div>
              {on && (
                <UrlField
                  label={`${SOCIAL_NAMES[key]} link`}
                  className="pb-1.5 pt-1"
                  value={valueOf(content, key)}
                  placeholder={example}
                  onChange={(value) => set({ [key]: value } as SignatureContent)}
                />
              )}
            </li>
          );
        })}
        {group === 'all' && !more && hidden.length > 0 && (
          <li>
            <button
              type="button"
              onClick={() => setMore(true)}
              className="flex min-h-12 w-full items-center gap-2 px-4 text-left text-[12.5px] font-medium text-[var(--app-text)] outline-none focus-visible:ring-2 focus-visible:ring-[#121414]"
            >
              <ChevronDown className="h-4 w-4 shrink-0" aria-hidden />
              {hidden.length} more: {hidden.map((n) => SOCIAL_NAMES[n.key]).join(', ')}
            </button>
          </li>
        )}
      </ul>
      <Verdict />
    </SectionScreen>
  );
}

/** Two buttons that go to a business's pages in Verdict, ProDesk's review app. */
function Verdict() {
  const trpc = useTRPC();
  const { content, set } = useStudio();
  const mine = useQuery({ ...trpc.reviews.directory.listMine.queryOptions(), retry: 1 });
  const on = !!content.verdiictUrl;
  if (!mine.data?.length && !on) return null;

  const base = originUrl(PRODESK_ORIGINS.reviews);
  const places = mine.data ?? [];
  const slug = content.verdiictUrl?.match(/\/r\/([^/?#]+)/)?.[1];
  const current = places.find((p) => p.reviewSlug === slug);
  const choose = (locationId: string) => {
    const place = places.find((p) => p.locationId === locationId);
    set({
      verdiictUrl: place ? `${base}/r/${place.reviewSlug}` : '',
      // Only a place listed in the public directory has a page with its reviews.
      verdiictReviewsUrl: place?.directoryPath ? `${base}${place.directoryPath}` : '',
    });
  };
  return (
    <section className={cn(CARD, 'p-4')}>
      <div className="flex items-center gap-3">
        <BrandTile brand={{ mono: initialsOf(current?.brandName ?? 'Verdict'), colour: '#121414', logo: current?.logoUrl ?? undefined }} />
        <div className="min-w-0 flex-1">
          <p className="text-[13.5px] font-medium leading-5">Reviews from Verdict</p>
          <p className="text-[12px] leading-[17px] text-[#6c7272]">Adds “Get a review” and “See reviews” under your signature.</p>
        </div>
        <Switch label="Reviews from Verdict" on={on} onChange={(next) => choose(next ? (places[0]?.locationId ?? '') : '')} />
      </div>
      {on && places.length > 1 && (
        <Select
          label="Which business"
          className="mt-3"
          value={current?.locationId ?? ''}
          onChange={choose}
          options={[
            ...(current ? [] : [{ id: '', name: 'Someone else’s business' }]),
            ...places.map((p) => ({ id: p.locationId, name: p.locationName === p.brandName ? p.brandName : `${p.brandName} · ${p.locationName}` })),
          ]}
        />
      )}
      {on && current && !current.directoryPath && (
        <p className="mt-2 text-[12px] leading-[17px] text-[#6c7272]">“See reviews” is left out: this business isn’t in the public Verdict directory yet.</p>
      )}
    </section>
  );
}
