/** What a signature does: banners, links to the brand's other apps, a button. */
import { useState, type ReactNode } from 'react';
import { Link } from 'wouter';
import { CalendarDays, ChevronRight, MapPinned, Star, type LucideIcon } from '@shared/components/icons';
import { SIGN_OFFS, type SignatureContent } from '@server/modules/signatures/content';
import { bareUrl, dayMonth, toAddress } from '@shared/lib/desk-format';
import { LINK, LongText, Note, Pick, Row, Text } from '@shared/components/prodesk/page';
import { CARD, Chip, EYEBROW, Switch } from '@shared/components/prodesk/ui';
import { cn } from '@shared/lib/utils';
import { Line, PictureField, SectionScreen, Slider, useUpload } from '../../parts/pieces';
import { useStudio, valueOf } from '../../parts/studio';
import { useSigkitt } from '../../sigkitt';

/** An address typed by hand, checked once they've left the field. */
export function UrlField({ label, value, onChange, placeholder, hint, error, className }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  hint?: ReactNode;
  error?: string;
  className?: string;
}) {
  const [left, setLeft] = useState(false);
  return (
    <Text
      label={label}
      type="url"
      inputMode="url"
      autoComplete="off"
      autoCapitalize="none"
      spellCheck={false}
      value={value}
      placeholder={placeholder}
      className={className}
      hint={hint}
      error={error ?? (left && value.trim() && !toAddress(value) ? 'That isn’t a full web address yet.' : undefined)}
      onChange={(e) => {
        setLeft(false);
        onChange(e.target.value);
      }}
      onBlur={() => setLeft(true)}
    />
  );
}

export function BannerSection() {
  const { content, set, department, kind } = useStudio();
  const { timeZone, manages } = useSigkitt();
  const upload = useUpload();
  const { campaign } = department;
  const on = valueOf(content, 'campaignBanner');
  return (
    <SectionScreen title="Banners and campaigns">
      <section className={cn(CARD, 'p-4')}>
        <Line
          title="Include the active campaign"
          sub={manages ? `Whichever campaign is live for ${department.name} shows under ${kind === 'signature' ? 'your' : 'their'} emails.` : `Your admin picks the banner for ${department.name}.`}
        >
          <Switch label="Include the active campaign" on={on} onChange={(campaignBanner) => set({ campaignBanner })} />
        </Line>
        {on && (
          <div className="mt-3 border-t border-[#eceeee] pt-3">
            {campaign ? (
              <>
                <img src={campaign.imageUrl} alt={`Banner of ${campaign.name}`} className="max-h-[120px] w-full rounded-[8px] bg-[#f5f6f6] object-contain" />
                <dl className="mt-2 divide-y divide-[#eceeee]">
                  <Row label="Campaign">
                    <span className="inline-flex items-center gap-2">
                      {campaign.name} <Chip tone="green">Live</Chip>
                    </span>
                  </Row>
                  {campaign.linkUrl && <Row label="Clicks go to">{bareUrl(campaign.linkUrl)}</Row>}
                  {campaign.endsAt && <Row label="Until">{dayMonth(campaign.endsAt, timeZone)}</Row>}
                </dl>
              </>
            ) : (
              <p className="text-[12.5px] leading-[18px] text-[#6c7272]">No campaign is live right now. When one starts, its banner shows here.</p>
            )}
            {manages && (
              <Link href="/campaigns" className={cn(LINK, 'mt-2 inline-flex items-center text-[12.5px]')}>
                Go to Campaigns <ChevronRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
            )}
          </div>
        )}
      </section>
      {on && <Note tone="blue">Campaign banners change on their own, so nobody has to copy their signature again. Some email apps keep showing an earlier banner for a while.</Note>}

      <p className={cn(EYEBROW, 'pt-2')}>{on ? 'When no campaign is live' : 'Or use your own banner'}</p>
      <PictureField
        title="Your own banner"
        hint="600 × 100 px · PNG or JPG · under 200 KB"
        kind="banner"
        url={valueOf(content, 'bannerUrl')}
        upload={upload}
        onChange={(picture) => set({ bannerUrl: picture?.url ?? '', showBanner: !!picture })}
      />
      {content.bannerUrl && (
        <section className={cn(CARD, 'space-y-4 p-4')}>
          <Line title="Show it">
            <Switch label="Show your own banner" on={valueOf(content, 'showBanner')} onChange={(showBanner) => set({ showBanner })} />
          </Line>
          <UrlField label="Where it goes" value={valueOf(content, 'bannerLinkUrl')} placeholder="harbourcafe.com.au/menu" onChange={(bannerLinkUrl) => set({ bannerLinkUrl })} />
          <Slider label="Width" value={valueOf(content, 'bannerWidth')} min={200} max={700} step={20} onChange={(bannerWidth) => set({ bannerWidth })} />
        </section>
      )}
    </SectionScreen>
  );
}

const LINKS: { field: 'bookingUrl' | 'reviewUrl' | 'calendarUrl'; title: string; shows: string; placeholder: string; icon: LucideIcon }[] = [
  { field: 'bookingUrl', title: 'Booking link', shows: 'Shows as “Book online”', placeholder: 'harbourcafe.com.au/book', icon: MapPinned },
  { field: 'reviewUrl', title: 'Google review link', shows: 'Shows as “Review us on Google”', placeholder: 'g.page/r/…/review', icon: Star },
  { field: 'calendarUrl', title: 'Calendar link', shows: 'Lets people book a meeting with you', placeholder: 'calendly.com/you/30min', icon: CalendarDays },
];

export function IntegrationsSection() {
  const { content, set } = useStudio();
  // Switched on but still empty: the field has to open before there's anything to keep.
  const [open, setOpen] = useState<string[]>([]);
  return (
    <SectionScreen title="Integrations" sub="Add live links from your other apps. Only switched-on items show in your signature.">
      {LINKS.map(({ field, title, shows, placeholder, icon: Icon }) => {
        const value = valueOf(content, field);
        const on = !!value || open.includes(field);
        return (
          <section key={field} className={cn(CARD, 'p-4')}>
            <div className="flex items-center gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[8px] bg-[var(--app-pale)] text-[var(--app)]">
                <Icon className="h-[18px] w-[18px]" aria-hidden />
              </span>
              <Line title={title} sub={shows} className="flex-1">
                <Switch
                  label={title}
                  on={on}
                  onChange={(next) => {
                    setOpen((now) => (next ? [...now, field] : now.filter((f) => f !== field)));
                    if (!next) set({ [field]: '' } as SignatureContent);
                  }}
                />
              </Line>
            </div>
            {on && <UrlField label="Link" className="mt-3" value={value} placeholder={placeholder} onChange={(v) => set({ [field]: v } as SignatureContent)} />}
          </section>
        );
      })}
      <Note tone="blue">Tip: paste a short link from Addey to change where it goes later, without anyone copying their signature again.</Note>
    </SectionScreen>
  );
}

const CTA_MAX = 24;
const DISCLAIMER_MAX = 300;
const counted = (text: string, max: number) => (
  <span className="flex justify-between gap-2">
    <span />
    <span className="tabular-nums">
      {text.length}/{max}
    </span>
  </span>
);

export function ActionSection() {
  const { content, set, problems, base, kind } = useStudio();
  const signOff = valueOf(content, 'signOff');
  const cta = valueOf(content, 'customCta');
  const disclaimer = valueOf(content, 'disclaimer');
  const unfinished = problems.customCta ?? problems.customCtaUrl;
  return (
    <SectionScreen title="Call to action" blocked={unfinished && 'The button needs both words and a link before this can save.'}>
      <section className={cn(CARD, 'p-4')}>
        <p className={cn(EYEBROW, 'mb-2')}>Sign-off</p>
        <Pick
          label="Sign-off"
          value={signOff || 'none'}
          onChange={(next) => set({ signOff: next === 'none' ? '' : next })}
          options={[
            ...SIGN_OFFS.map((s) => ({ id: s as string, name: s })),
            ...(signOff && !SIGN_OFFS.includes(signOff as (typeof SIGN_OFFS)[number]) ? [{ id: signOff, name: signOff }] : []),
            { id: 'none', name: 'None' },
          ]}
        />
      </section>
      <section className={cn(CARD, 'space-y-4 p-4')}>
        <Text
          label="Button text"
          value={cta}
          maxLength={CTA_MAX}
          placeholder="Book a table"
          error={problems.customCta}
          hint={counted(cta, CTA_MAX)}
          onChange={(e) => set({ customCta: e.target.value })}
        />
        <UrlField
          label="Button link"
          value={valueOf(content, 'customCtaUrl')}
          placeholder="harbourcafe.com.au/book"
          error={problems.customCtaUrl}
          onChange={(customCtaUrl) => set({ customCtaUrl })}
        />
      </section>
      <section className={cn(CARD, 'p-4')}>
        <LongText
          label="Legal disclaimer (optional)"
          rows={4}
          value={disclaimer}
          maxLength={DISCLAIMER_MAX}
          placeholder="This email and any attachments are confidential…"
          hint={counted(disclaimer, DISCLAIMER_MAX)}
          onChange={(e) => set({ disclaimer: e.target.value })}
        />
        {kind === 'signature' && base.disclaimer && disclaimer !== base.disclaimer && (
          <button type="button" className={cn(LINK, 'mt-2 text-[12.5px]')} onClick={() => set({ disclaimer: base.disclaimer })}>
            Use your company’s wording
          </button>
        )}
      </section>
    </SectionScreen>
  );
}
