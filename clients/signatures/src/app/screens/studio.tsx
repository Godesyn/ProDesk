/** Where a signature is made: the list of its ten parts, or one of them. */
import { useState, type ComponentType, type ReactNode } from 'react';
import { Link, Redirect, useLocation } from 'wouter';
import { Check, ChevronRight, CircleAlert } from '@shared/components/icons';
import type { SignatureContent } from '@server/modules/signatures/content';
import { plural } from '@shared/lib/desk-format';
import { cn } from '@shared/lib/utils';
import { Note, PageHead } from '@shared/components/prodesk/page';
import { Btn, CARD, Chip } from '@shared/components/prodesk/ui';
import { BackTo, COLUMNS, GenerateLink, Steps } from '../parts/pieces';
import { FullPreview, PhonePreview, PreviewPanel } from '../parts/preview';
import { SECTIONS, isDone, type SectionId } from '../parts/sections';
import { StudioProvider, useStudio, type StudioTarget } from '../parts/studio';
import { ActionSection, BannerSection, IntegrationsSection } from './sections/extras';
import { DetailsSection } from './sections/details';
import { AppearanceSection, ColoursSection, TemplateSection } from './sections/looks';
import { PicturesSection } from './sections/pictures';
import { SocialSection } from './sections/social';

const SCREENS: Record<SectionId, ComponentType> = {
  template: TemplateSection,
  colours: ColoursSection,
  appearance: AppearanceSection,
  banner: BannerSection,
  integrations: IntegrationsSection,
  action: ActionSection,
  person: () => <DetailsSection open="person" />,
  contact: () => <DetailsSection open="contact" />,
  social: SocialSection,
  pictures: PicturesSection,
};

interface Around {
  /** Above the list: where you are. */
  head: ReactNode;
  back: { href: string; label: string };
  /** What comes after. Null = the list is all there is to do. */
  next: { label: string; go: (navigate: (to: string) => void) => void } | null;
}

export function Studio({ target, section, ...around }: { target: StudioTarget; section?: string } & Around) {
  const Screen = section ? SCREENS[section as SectionId] : null;
  const part = SECTIONS.find((s) => s.id === section);
  if (section && (!Screen || (part?.personal && target.kind === 'department'))) return <Redirect to={target.path} replace />;
  return <StudioProvider target={target}>{Screen ? <Screen key={section} /> : <SectionList {...around} />}</StudioProvider>;
}

function SectionList({ head, back, next }: Around) {
  const { kind, path, content, data, changed, commit, discard, saving } = useStudio();
  const [, navigate] = useLocation();
  const [full, setFull] = useState(false);
  const sections = SECTIONS.filter((s) => kind === 'signature' || !s.personal);
  const done = (s: (typeof SECTIONS)[number]) => isDone(kind === 'department' && s.id === 'contact' ? { ...s, required: false } : s, content);
  const missing = kind === 'signature' ? sections.filter((s) => s.required && !done(s)) : [];
  const go = () => next?.go(navigate);

  return (
    <>
      <BackTo href={back.href}>{back.label}</BackTo>
      {head}
      <div className={COLUMNS}>
        <div className="min-w-0">
          <PhonePreview className="mb-4 lg:hidden" />
          {missing.length > 0 && (
            <Note tone="amber" className="mb-3" title={missing.length === 1 ? 'One thing left to do' : 'Two things left to do'}>
              Fill in {missing.map((s) => s.name.toLowerCase()).join(' and ')} before you install it.
            </Note>
          )}
          {changed.length > 0 && (
            <Note
              tone="amber"
              className="mb-3"
              title="You have changes that aren’t saved"
              action={
                <span className="flex gap-2">
                  <Btn look="outline" disabled={saving} onClick={discard}>
                    Discard
                  </Btn>
                  <Btn look="app" disabled={saving} onClick={() => void commit()}>
                    {saving ? 'Saving…' : 'Save'}
                  </Btn>
                </span>
              }
            />
          )}
          <ul className={cn(CARD, 'divide-y divide-[#eceeee]')}>
            {sections.map((s) => {
              const ok = kind === 'department' ? true : done(s);
              return (
                <li key={s.id}>
                  <Link
                    href={`${path}/${s.id}`}
                    className="flex min-h-[54px] items-center gap-3 px-4 py-2 outline-none first:rounded-t-[12px] hover:bg-[#fafafa] focus-visible:ring-2 focus-visible:ring-[#121414]"
                  >
                    {ok ? (
                      <span className="grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full bg-[var(--app)] text-white">
                        <Check className="h-3 w-3" strokeWidth={3} aria-hidden />
                      </span>
                    ) : (
                      <CircleAlert className="h-[18px] w-[18px] shrink-0 text-[#c2610c]" aria-label="Not finished" />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2 text-[13.5px] font-medium leading-5">
                        {s.name}
                        {s.required && !ok && <Chip tone="amber">Required</Chip>}
                      </span>
                      <span className="block truncate text-[12px] leading-4 text-[#6c7272]">{s.note(content)}</span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#8a8f8f]" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
        <PreviewPanel className="h-fit max-lg:hidden lg:sticky lg:top-4">
          <div className="mt-4 flex gap-2">
            <Btn look="outline" className="h-11 flex-1" onClick={() => setFull(true)}>
              Full preview
            </Btn>
            {next && (
              <Btn look="app" className="h-11 flex-1" disabled={missing.length > 0} onClick={go}>
                {next.label}
              </Btn>
            )}
          </div>
        </PreviewPanel>
      </div>
      {next && (
        <div className="sticky bottom-0 z-10 -mx-4 mt-5 border-t border-[#eceeee] bg-white px-4 py-3 md:-mx-8 md:px-8 lg:hidden">
          <Btn look="app" className="h-11 w-full" disabled={missing.length > 0} onClick={go}>
            {next.label}
          </Btn>
        </div>
      )}
      {full && (
        <FullPreview
          data={data}
          onClose={() => setFull(false)}
          onNext={
            next && kind === 'signature' && !missing.length
              ? () => {
                  setFull(false);
                  go();
                }
              : undefined
          }
        />
      )}
    </>
  );
}

export function SignatureHead({ content, name }: { content: SignatureContent; name: string }) {
  const done = SECTIONS.filter((s) => isDone(s, content)).length;
  const ready = done === SECTIONS.length;
  return (
    <>
      <Steps at={ready ? 3 : 2} />
      <PageHead
        title={name}
        sub={ready ? `Step 3 of 4 · All ${plural(done, 'part')} done.` : `Step 2 of 4 · ${done} of ${SECTIONS.length} parts done.`}
      >
        <GenerateLink />
      </PageHead>
    </>
  );
}
