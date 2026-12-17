/**
 * Signatures saved before SigKitt kept them in the account: they only exist in this
 * browser. Offered once; the old copy is left where it is.
 */
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { plural } from '@shared/lib/desk-format';
import { toastError } from '@shared/lib/errors';
import { useTRPC } from '@shared/lib/trpc';
import { NOTE_LINK, Note } from '@shared/components/prodesk/page';
import { Btn } from '@shared/components/prodesk/ui';
import { useSigkitt } from '../sigkitt';
import { useSigkittInvalidate } from '../use-invalidate';
import { pictureIssue, shrinkPicture } from './pictures';
import { useUpload } from './pieces';

interface OldSave {
  name: string;
  data: Record<string, unknown>;
}

const OLD = 'sig_studio_saved';
const doneKey = (brandId: string) => `sigkitt:brought-over:${brandId}`;
const PICTURES = { photoUrl: 'photo', logoUrl: 'logo', barLogoUrl: 'logo', poweredByLogoUrl: 'logo', bannerUrl: 'banner' } as const;

function readOld(brandId: string): OldSave[] {
  try {
    if (localStorage.getItem(doneKey(brandId))) return [];
    // Before departments there was one list for every brand, until the first one opened took it over.
    const stored = localStorage.getItem(`${OLD}::${brandId}`) ?? (localStorage.getItem('sig_studio_scope_migrated') ? null : localStorage.getItem(OLD));
    const saves = JSON.parse(stored ?? '[]') as OldSave[];
    // The earlier app saved its own example for everyone who opened it.
    return saves.filter((s) => s.data?.fullName && s.data.email !== 'alex@acmecorp.com');
  } catch {
    return [];
  }
}

export function OldSaves() {
  const trpc = useTRPC();
  const { brand } = useSigkitt();
  const upload = useUpload();
  const { afterVersionChange } = useSigkittInvalidate();
  const [saves, setSaves] = useState(() => readOld(brand.id));
  const bring = useMutation(trpc.sigkitt.versions.bringOver.mutationOptions());
  const [busy, setBusy] = useState(false);
  if (!saves.length) return null;

  const finish = () => {
    localStorage.setItem(doneKey(brand.id), '1');
    setSaves([]);
  };
  /** Its pictures used to be inside the signature itself, which email apps drop. */
  const withPictures = async ({ name, data }: OldSave): Promise<OldSave> => {
    const next = { ...data };
    for (const [field, kind] of Object.entries(PICTURES)) {
      const url = data[field];
      if (typeof url !== 'string' || !url.startsWith('data:')) continue;
      const blob = await (await fetch(url)).blob();
      const file = new File([blob], `${field}.${blob.type.split('/')[1]?.replace(/\+.*/, '') ?? 'png'}`, { type: blob.type });
      // One broken picture mustn't keep the rest of the work behind.
      next[field] = await upload(pictureIssue(file) ? await shrinkPicture(file, kind) : file).then(
        (p) => p.url,
        () => '',
      );
    }
    return { name, data: next };
  };
  const run = async () => {
    setBusy(true);
    try {
      const ready: OldSave[] = [];
      for (const save of saves) ready.push(await withPictures(save));
      const { kept, left } = await bring.mutateAsync({ brandId: brand.id, saved: ready });
      finish();
      await afterVersionChange();
      toast.success(`${plural(kept, 'signature')} brought over${left ? `. ${left} didn’t fit: you can have 50.` : ''}`);
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Note
      className="mb-4"
      title={`${plural(saves.length, 'signature')} saved in this browser only`}
      action={
        <span className="flex items-center gap-3">
          <button type="button" className={NOTE_LINK} disabled={busy} onClick={finish}>
            No thanks
          </button>
          <Btn look="outline" disabled={busy} onClick={() => void run()}>
            {busy ? 'Bringing them over…' : 'Bring them over'}
          </Btn>
        </span>
      }
    >
      They’re from the earlier SigKitt. Bring them over to open them anywhere you sign in.
    </Note>
  );
}
