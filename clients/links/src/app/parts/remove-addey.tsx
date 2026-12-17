import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useCrossAppOpen } from '@shared/auth/use-cross-app';
import { Row, Text } from '@shared/components/prodesk/page';
import { Btn, Modal } from '@shared/components/prodesk/ui';
import { toastError } from '@shared/lib/errors';
import { PRODESK_ORIGINS } from '@shared/lib/origins';
import { useTRPC } from '@shared/lib/trpc';
import { PARKING_DAYS } from '@server/modules/short-links/code-state';
import { useAddey } from '../addey';
import { plural } from '../format';

/** Taking Addey off the brand. With codes in print that takes typing a word. */
export function RemoveAddey({ onClose }: { onClose: () => void }) {
  const trpc = useTRPC();
  const { brand, overview } = useAddey();
  const openCrossApp = useCrossAppOpen();
  const { live, liveCampaigns } = overview.counts;
  const [typed, setTyped] = useState('');
  const sure = live + liveCampaigns === 0 || typed.trim().toUpperCase() === 'REMOVE';
  const remove = useMutation({
    ...trpc.addey.removeFromBrand.mutationOptions(),
    onSuccess: () => {
      toast.success(`Addey was removed from ${brand.name}`);
      void openCrossApp(PRODESK_ORIGINS.dashboard, '/');
    },
    onError: (e) => toastError(e),
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (sure) remove.mutate({ brandId: brand.id });
  };
  // Once it's gone we're on our way to ProDesk, so the button stays busy.
  const busy = remove.isPending || remove.isSuccess;

  return (
    <Modal title={`Remove Addey from ${brand.name}?`} focusFirst="input" onClose={onClose} className="max-w-[440px]">
      <form onSubmit={submit} className="p-5">
        <dl className="divide-y divide-[#f0f2f2] rounded-[10px] border border-[#e2e4e5] px-4">
          <Row label="Live codes switched off">{live.toLocaleString('en-AU')}</Row>
          <Row label="Live campaigns stopped">{liveCampaigns.toLocaleString('en-AU')}</Row>
        </dl>
        <p className="mt-4 text-[13px] leading-5 text-[#4b4f4f]">
          Printed codes show a “paused” page. Your links, QR designs and numbers are kept for {PARKING_DAYS} days. Add Addey back before then and
          everything is where you left it.
        </p>
        {live + liveCampaigns > 0 && (
          <Text
            className="mt-4"
            label={`Type REMOVE to switch off ${plural(live + liveCampaigns, 'code')}`}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            autoCapitalize="characters"
          />
        )}
        <div className="mt-5 flex justify-end gap-2 max-md:flex-col-reverse">
          <Btn look="outline" className="max-md:h-11" onClick={onClose}>
            Keep Addey
          </Btn>
          <Btn type="submit" look="danger" className="max-md:h-11" disabled={!sure || busy}>
            {busy ? 'Removing…' : 'Remove Addey'}
          </Btn>
        </div>
      </form>
    </Modal>
  );
}
