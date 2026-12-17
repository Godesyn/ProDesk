import { useMemo, useState } from 'react';
import type { TemplateId } from '@server/modules/signatures/content';
import { TEMPLATES, type SignatureData } from '@shared/signatures';
import { Pick } from '@shared/components/prodesk/page';
import { Chip } from '@shared/components/prodesk/ui';
import { cn } from '@shared/lib/utils';
import { Thumb } from './drawn';

type Filter = 'all' | 'photo' | 'text' | 'outlook';

const FILTERS: { id: Filter; name: string; fits: (t: (typeof TEMPLATES)[number]) => boolean }[] = [
  { id: 'all', name: `All ${TEMPLATES.length}`, fits: () => true },
  { id: 'photo', name: 'With photo', fits: (t) => t.photo },
  { id: 'text', name: 'Text only', fits: (t) => !t.photo },
  { id: 'outlook', name: 'Outlook-safe', fits: (t) => t.outlook },
];

/** Someone in no particular brand, so a layout shows what it can do before anything is filled in. */
const FACE =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80'%3E%3Crect width='80' height='80' fill='%23e6dff2'/%3E%3Ccircle cx='40' cy='31' r='14' fill='%23b9a3dd'/%3E%3Cpath d='M12 80c2-19 14-28 28-28s26 9 28 28z' fill='%23b9a3dd'/%3E%3C/svg%3E";

/** What a template looks like with these details; empty ones are filled with an example. */
export function example(data: SignatureData, template: TemplateId): SignatureData {
  const { photo } = TEMPLATES.find((t) => t.id === template)!;
  return {
    ...data,
    template,
    fullName: data.fullName || 'Alex Johnson',
    jobTitle: data.jobTitle || 'Manager',
    email: data.email || 'alex@example.com',
    phone: data.phone || '02 5550 0140',
    photoUrl: data.photoUrl || FACE,
    showPhoto: photo,
    // The same banner eight times says nothing about the layouts.
    showBanner: false,
    disclaimer: '',
  };
}

export function TemplateGrid({ data, value, onPick }: { data: SignatureData; value: TemplateId; onPick: (template: TemplateId) => void }) {
  const [filter, setFilter] = useState<Filter>('all');
  const { fits } = FILTERS.find((f) => f.id === filter)!;
  const shown = useMemo(() => TEMPLATES.filter(fits).map((t) => ({ ...t, data: example(data, t.id) })), [fits, data]);
  return (
    <>
      <Pick label="Which templates" value={filter} onChange={setFilter} options={FILTERS} className="mb-4" />
      <ul className="grid grid-cols-1 gap-3 min-[460px]:grid-cols-2 xl:grid-cols-4">
        {shown.map((t) => {
          const on = t.id === value;
          return (
            <li key={t.id}>
              <button
                type="button"
                aria-pressed={on}
                title={t.description}
                onClick={() => onPick(t.id)}
                className={cn(
                  'block w-full rounded-[12px] border bg-white p-2 text-left outline-none transition-shadow hover:shadow-[0_4px_16px_rgba(60,30,100,.1)] focus-visible:ring-2 focus-visible:ring-[#121414]',
                  on ? 'border-[var(--app)] shadow-[0_0_0_1px_var(--app)]' : 'border-[#e2e4e5]',
                )}
              >
                <span className="block rounded-[8px] bg-[var(--app-pale)] p-2">
                  <Thumb data={t.data} width={t.id === 'imagecard' || t.id === 'brandedcard' ? t.data.imageCardWidth : 440} className="h-[112px] rounded-[6px] bg-white" />
                </span>
                <span className="flex h-9 items-center justify-between gap-2 px-1.5 pt-1">
                  <span className="text-[13px] font-medium">{t.name}</span>
                  {on ? <Chip>Current</Chip> : <span className="text-[12.5px] font-medium text-[var(--app-text)]">Use</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** Changing the layout. One made for words alone leaves the photo out; it can be switched back on under "Photo & logo". */
export const withTemplate = (template: TemplateId, photoUrl: string | undefined) => ({
  template,
  showPhoto: !!photoUrl && TEMPLATES.find((t) => t.id === template)!.photo,
});
