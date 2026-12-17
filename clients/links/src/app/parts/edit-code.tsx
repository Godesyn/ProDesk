/** The small windows that change one thing about a code that exists. */
import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useTRPC } from '@shared/lib/trpc';
import { toastError } from '@shared/lib/errors';
import { Btn, Modal } from '@shared/components/prodesk/ui';
import type { QrConfig } from '@shared/components/prodesk/code-qr';
import { qrRisks } from '@server/modules/short-links/qr-scan';
import { useLinksInvalidate } from '../use-invalidate';
import { pageOf } from '../format';
import { DestinationField, ShortLinkField, TagsField, useDestination, useShortLink } from './link-fields';
import { Note, Text } from '@shared/components/prodesk/page';
import { QrDesigner, QrPreview } from './qr-designer';

interface Code {
  id: string;
  slug: string;
  nickname: string | null;
  tags: string[];
  destinationUrl: string | null;
  qrConfig: QrConfig | null;
  firstLiveAt: Date | string | null;
  isActive: boolean;
}

function useSave(onSaved: () => void) {
  const trpc = useTRPC();
  const { afterCampaignChange } = useLinksInvalidate();
  return useMutation({
    ...trpc.shortLinks.update.mutationOptions(),
    onSuccess: () => {
      afterCampaignChange();
      onSaved();
    },
    onError: (e) => toastError(e),
  });
}

function Buttons({ onClose, busy, disabled, save = 'Save' }: { onClose: () => void; busy: boolean; disabled?: boolean; save?: string }) {
  return (
    <div className="mt-5 flex justify-end gap-2 max-md:flex-col-reverse">
      <Btn look="outline" className="max-md:h-11" onClick={onClose}>
        Cancel
      </Btn>
      <Btn type="submit" look="app" className="max-md:h-11" disabled={busy || disabled}>
        {busy ? 'Saving…' : save}
      </Btn>
    </div>
  );
}

export function ChangeDestination({ code, onClose }: { code: Code; onClose: () => void }) {
  const [raw, setRaw] = useState(code.destinationUrl ?? '');
  const destination = useDestination(raw);
  const save = useSave(() => {
    toast.success(code.firstLiveAt ? `Your QR now opens ${pageOf(destination.url!)}. The printed QR stays the same.` : 'Destination changed');
    onClose();
  });
  const broken = destination.state === 'broken';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (destination.url) save.mutate({ id: code.id, destinationUrl: destination.url });
  };
  return (
    <Modal title="Change destination" focusFirst="input" onClose={onClose} className="max-w-[480px]">
      <form onSubmit={submit} noValidate className="p-5">
        <DestinationField
          autoFocus
          value={raw}
          onChange={setRaw}
          destination={destination}
          hint={code.isActive ? 'Changes straight away for everyone who scans the code.' : undefined}
        />
        {broken && code.isActive && (
          <Note tone="amber" className="mt-3">
            This code is live. If you save now, people will land on a page that doesn’t open.
          </Note>
        )}
        <Buttons
          onClose={onClose}
          busy={save.isPending}
          disabled={!destination.url || destination.state === 'checking' || destination.url === code.destinationUrl}
          save={broken ? 'Save anyway' : 'Save'}
        />
      </form>
    </Modal>
  );
}

/** Name, tags, and the short link while nothing has been printed with it. */
export function EditDetails({ code, onClose }: { code: Code; onClose: () => void }) {
  const [name, setName] = useState(code.nickname ?? '');
  const [typed, setTyped] = useState(code.slug);
  const [tags, setTags] = useState(code.tags);
  const link = useShortLink(typed, name, code.slug);
  const save = useSave(() => {
    toast.success('Saved');
    onClose();
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !link.slug) return;
    save.mutate({ id: code.id, nickname: name.trim(), tags, ...(link.slug !== code.slug && { slug: link.slug }) });
  };
  return (
    <Modal title="Edit details" focusFirst="input" onClose={onClose} className="max-w-[480px]">
      <form onSubmit={submit} noValidate className="space-y-5 p-5">
        <Text
          label="Name (only you see this)"
          value={name}
          maxLength={80}
          onChange={(e) => setName(e.target.value)}
          error={name.trim() ? undefined : 'Give it a name.'}
        />
        <ShortLinkField
          link={link}
          onChange={setTyped}
          locked={code.firstLiveAt ? 'This code has been live, so its short link stays: printed copies depend on it.' : undefined}
        />
        <TagsField value={tags} onChange={setTags} />
        <Buttons onClose={onClose} busy={save.isPending} disabled={!name.trim() || !link.slug} />
      </form>
    </Modal>
  );
}

export function EditStyle({ code, onClose }: { code: Code; onClose: () => void }) {
  const [config, setConfig] = useState<QrConfig>(code.qrConfig ?? {});
  const save = useSave(() => {
    toast.success('QR style saved');
    onClose();
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate({ id: code.id, qrConfig: config });
  };
  return (
    <Modal title="QR design" onClose={onClose} className="max-w-[760px]">
      <form onSubmit={submit} className="p-5">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-[240px_minmax(0,1fr)]">
          <div>
            <QrPreview slug={code.slug} config={config} />
            {code.firstLiveAt && (
              <p className="mt-3 text-[12px] leading-[17px] text-[#6c7272]">
                Codes you’ve already printed keep working. The new look is for the next time you print.
              </p>
            )}
          </div>
          <QrDesigner value={config} onChange={setConfig} />
        </div>
        <Buttons onClose={onClose} busy={save.isPending} disabled={code.isActive && qrRisks(config).blocking} />
      </form>
    </Modal>
  );
}
