/** Who it's from and how to reach them: the two parts a signature can't go without. */
import { useId, useState, type ReactNode } from 'react';
import { ChevronDown } from '@shared/components/icons';
import { JOB_TITLE_MAX } from '@server/modules/signatures/checks';
import { plural } from '@shared/lib/desk-format';
import { cn } from '@shared/lib/utils';
import { Text } from '@shared/components/prodesk/page';
import { CARD, Chip, Tick } from '@shared/components/prodesk/ui';
import { PlacesAddressInput } from '@shared/components/ui/places-address-input';
import { SectionScreen } from '../../parts/pieces';
import { SECTIONS, isDone, type SectionId } from '../../parts/sections';
import { useStudio, valueOf } from '../../parts/studio';
import { UrlField } from './extras';

export function DetailsSection({ open }: { open: 'person' | 'contact' }) {
  const { content, set, kind, problems } = useStudio();
  const ofPerson = kind === 'signature';
  const left = SECTIONS.filter((s) => s.required && (ofPerson || !s.personal) && !isDone(s, content)).length;
  // Someone who has just arrived isn't told off about fields they haven't reached.
  const [touched, setTouched] = useState<string[]>([]);
  const touch = (field: string) => setTouched((now) => (now.includes(field) ? now : [...now, field]));
  const problem = (field: 'fullName' | 'jobTitle' | 'email' | 'phone') =>
    touched.includes(field) || (field === 'jobTitle' && content.jobTitle) ? problems[field] : undefined;
  const bad = ofPerson ? (['fullName', 'jobTitle', 'phone'] as const).filter((f) => problem(f)).length : 0;

  return (
    <SectionScreen
      title={ofPerson ? 'Personal info & contact details' : 'Contact details'}
      sub={
        ofPerson
          ? left
            ? `${plural(left, 'required section')} left before you can install.`
            : 'Both required sections are done.'
          : 'What everyone here has in common. Their own name, title and numbers stay.'
      }
      blocked={bad ? `${plural(bad, 'field needs', 'fields need')} a fix before this section can save.` : null}
    >
      {ofPerson && (
        <Fold id="person" title="Personal info" startOpen={open === 'person'}>
          <Text
            label="Full name"
            autoComplete="name"
            maxLength={80}
            value={valueOf(content, 'fullName')}
            error={problem('fullName')}
            onChange={(e) => set({ fullName: e.target.value })}
            onBlur={() => touch('fullName')}
          />
          <Text
            label="Job title"
            autoComplete="organization-title"
            maxLength={80}
            value={valueOf(content, 'jobTitle')}
            error={problem('jobTitle')}
            hint={`${valueOf(content, 'jobTitle').length}/${JOB_TITLE_MAX}`}
            onChange={(e) => set({ jobTitle: e.target.value })}
          />
          <Text
            label="Team or department (optional)"
            maxLength={80}
            value={valueOf(content, 'department')}
            hint="Printed next to your title."
            onChange={(e) => set({ department: e.target.value })}
          />
        </Fold>
      )}
      <Fold id="contact" title="Contact details" startOpen={open === 'contact' || !ofPerson}>
        {ofPerson && <Text label="Email" value={valueOf(content, 'email')} disabled hint="The one you sign in to ProDesk with." />}
        {ofPerson && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Text
              label="Phone"
              type="tel"
              autoComplete="tel"
              maxLength={40}
              value={valueOf(content, 'phone')}
              error={problem('phone')}
              onChange={(e) => set({ phone: e.target.value })}
              onBlur={() => touch('phone')}
            />
            <Text label="Mobile (optional)" type="tel" maxLength={40} value={valueOf(content, 'mobile')} onChange={(e) => set({ mobile: e.target.value })} />
          </div>
        )}
        <Text label="Company" maxLength={120} value={valueOf(content, 'company')} onChange={(e) => set({ company: e.target.value })} />
        <UrlField label="Website" value={valueOf(content, 'website')} placeholder="harbourcafe.com.au" onChange={(website) => set({ website })} />
        <div>
          <p className="mb-1.5 text-[12.5px] font-medium leading-4">Address (optional)</p>
          <PlacesAddressInput value={valueOf(content, 'address')} onChange={(address) => set({ address })} />
        </div>
      </Fold>
    </SectionScreen>
  );
}

function Fold({ id, title, startOpen, children }: { id: SectionId; title: string; startOpen: boolean; children: ReactNode }) {
  const { content } = useStudio();
  const [open, setOpen] = useState(startOpen);
  const body = useId();
  return (
    <section className={CARD}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={body}
        onClick={() => setOpen(!open)}
        className="flex min-h-12 w-full items-center gap-2.5 rounded-[12px] px-4 text-left text-[14px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-[#121414]"
      >
        <Tick done={isDone(SECTIONS.find((s) => s.id === id)!, content)} />
        {title}
        <Chip>Required</Chip>
        <ChevronDown className={cn('ml-auto h-4 w-4 text-[#6c7272] transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      <div id={body} hidden={!open} className="space-y-4 border-t border-[#eceeee] p-4">
        {children}
      </div>
    </section>
  );
}
