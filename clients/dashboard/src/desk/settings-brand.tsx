import { useMemo, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, ChevronDown } from '@shared/components/icons';
import { toast } from 'sonner';
import { useTRPC } from '@shared/lib/trpc';
import { getErrorMessage, toastError } from '@shared/lib/errors';
import { cn } from '@shared/lib/utils';
import { Field } from '@shared/auth/desk/fields';
import { uploadBrandFile } from '@shared/pages/brand/storage';
import type { RouterOutputs } from '@server/trpc/router';
import { DEFAULT_TIME_ZONE } from '@server/modules/desk/time-zone';
import type { Brand } from '../suite/data';
import { BrandTile, Btn, CARD, TabHeading } from '@shared/components/prodesk/ui';

type Row = RouterOutputs['brands']['mine'][number];
const LOGO_TYPES = 'image/png,image/jpeg,image/webp,image/svg+xml';
const LOGO_MAX_MB = 5;

const MORE = [
  { id: 'brand-hub', name: 'Logos, colours and fonts', note: 'Your brand kit' },
  { id: 'info-hub', name: 'Business details', note: 'ABN, addresses, hours and policies' },
];

export function BrandTab({ brand, onOpenTool }: { brand: Brand; onOpenTool: (id: string) => void }) {
  const trpc = useTRPC();
  const { data: mine } = useQuery(trpc.brands.mine.queryOptions());
  const row = mine?.find((b) => b.id === brand.id);
  return (
    <>
      <TabHeading title="Brand profile" sub="Used in every app this brand has." />
      {row && <ProfileForm key={row.id} brand={brand} row={row} />}
      <div className={cn(CARD, 'mt-4 divide-y divide-[#f0f2f2] overflow-hidden')}>
        {MORE.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onOpenTool(t.id)}
            className="flex w-full items-center justify-between px-4 py-3 text-left outline-none hover:bg-[#fafbfb] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#121414]"
          >
            <span>
              <span className="block text-[13px] font-medium">{t.name}</span>
              <span className="block text-[12px] text-[#6c7272]">{t.note}</span>
            </span>
            <ArrowRight className="h-4 w-4 text-[#6c7272]" />
          </button>
        ))}
      </div>
    </>
  );
}

function ProfileForm({ brand, row }: { brand: Brand; row: Row }) {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const mayEdit = row.isOwner || row.permissions.includes('brandGuidelines');
  const [name, setName] = useState(row.businessName);
  const [website, setWebsite] = useState(row.website ?? '');
  const [timeZone, setTimeZone] = useState(row.timeZone ?? DEFAULT_TIME_ZONE);
  const [problem, setProblem] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const refresh = () => qc.invalidateQueries({ queryKey: trpc.brands.mine.queryKey() });
  const save = useMutation({
    ...trpc.brands.update.mutationOptions(),
    onSuccess: async () => {
      toast.success('Brand profile saved');
      await Promise.all([
        refresh(),
        // The home counts clicks by the brand's own day.
        qc.invalidateQueries({ queryKey: trpc.desk.home.queryKey({ brandId: brand.id }) }),
      ]);
    },
    onError: (e) => setProblem(getErrorMessage(e)),
  });
  const saveLogo = useMutation(trpc.brands.updateLogo.mutationOptions());

  const onLogo = async (picked: File | undefined) => {
    if (!picked) return;
    if (picked.size > LOGO_MAX_MB * 1024 * 1024) {
      toast.error(`Pick a logo under ${LOGO_MAX_MB} MB.`);
      return;
    }
    setUploading(true);
    try {
      const logoUrl = await uploadBrandFile(brand.id, 'logos', picked);
      await saveLogo.mutateAsync({ brandId: brand.id, logoUrls: [logoUrl, ...(row.logoUrls ?? []).filter((u) => u !== logoUrl)] });
      await refresh();
    } catch (e) {
      toastError(e);
    } finally {
      setUploading(false);
    }
  };

  const removeLogo = async () => {
    try {
      await saveLogo.mutateAsync({ brandId: brand.id, logoUrls: [] });
      await refresh();
    } catch (e) {
      toastError(e);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setProblem('Your brand needs a name.');
    save.mutate({ brandId: brand.id, businessName: name.trim(), website: website.trim(), timeZone });
  };

  return (
    <form onSubmit={submit} className={cn(CARD, 'space-y-4 p-5')}>
      <div className="flex items-center gap-3.5">
        <BrandTile brand={brand} className="h-14 w-14 rounded-[10px] text-[17px]" />
        {mayEdit && (
          <div>
            <div className="flex gap-2">
              <Btn look="outline" disabled={uploading} onClick={() => file.current?.click()}>
                {uploading ? 'Uploading…' : brand.logo ? 'Change logo' : 'Add a logo'}
              </Btn>
              {brand.logo && (
                <Btn look="outline" disabled={uploading || saveLogo.isPending} onClick={() => void removeLogo()}>
                  Remove
                </Btn>
              )}
            </div>
            <p className="mt-1 text-[11.5px] text-[#6c7272]">PNG, JPG, WebP or SVG, up to {LOGO_MAX_MB} MB</p>
            <input
              ref={file}
              type="file"
              accept={LOGO_TYPES}
              className="hidden"
              onChange={(e) => {
                void onLogo(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </div>
        )}
      </div>
      <Field
        label="Brand name"
        value={name}
        onChange={(e) => {
          setName(e.target.value);
          setProblem(null);
        }}
        error={problem ?? undefined}
        disabled={!mayEdit}
        maxLength={80}
      />
      <Field
        label="Website"
        value={website}
        onChange={(e) => setWebsite(e.target.value)}
        disabled={!mayEdit}
        placeholder="harbourcafe.com"
      />
      <TimeZoneField value={timeZone} onChange={setTimeZone} disabled={!mayEdit} />
      {mayEdit ? (
        <div className="flex justify-end">
          <Btn type="submit" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : 'Save'}
          </Btn>
        </div>
      ) : (
        <p className="text-[12px] text-[#6c7272]">Only the owner and admins can change this.</p>
      )}
    </form>
  );
}

function TimeZoneField({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled: boolean }) {
  // The saved one is kept in the list even if this browser doesn't know its name.
  const zones = useMemo(() => [...new Set([value, ...Intl.supportedValuesOf('timeZone')])].sort(), [value]);
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] leading-5 text-[#4b4f4f]">Time zone</span>
      <span className="relative block">
        <select
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          className="h-11 w-full appearance-none rounded-[5px] border border-[#e1e4e4] bg-white px-3.5 pr-9 text-[16px] outline-none focus:border-[#8a8f8f] focus:shadow-[0_0_0_3px_rgba(10,10,10,.07)] disabled:bg-[#f4f5f5] disabled:text-[#8a8f8f] lg:h-10 lg:text-[14px]"
        >
          {zones.map((z) => (
            <option key={z} value={z}>
              {z.replace(/_/g, ' ')}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6c7272]" />
      </span>
      <span className="mt-1.5 block text-[12px] text-[#6c7272]">Your daily numbers and campaign dates follow this clock.</span>
    </label>
  );
}
