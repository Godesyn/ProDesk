import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { plural } from '@shared/lib/desk-format';
import { toastError } from '@shared/lib/errors';
import { useTRPC } from '@shared/lib/trpc';
import { Text } from '@shared/components/prodesk/page';
import { Btn, Modal } from '@shared/components/prodesk/ui';
import { useSigkitt } from '../sigkitt';
import { useSigkittInvalidate } from '../use-invalidate';

/** Taking SigKitt off the brand. With signatures in people's emails that takes typing a word. */
export function RemoveSigkitt({ onClose }: { onClose: () => void }) {
  const trpc = useTRPC();
  const { brand, overview, free } = useSigkitt();
  const { afterBillingChange } = useSigkittInvalidate();
  const { installed = 0, liveCampaigns = 0, seats = 0 } = overview.counts ?? {};
  const [typed, setTyped] = useState('');
  const sure = !seats || typed.trim().toUpperCase() === 'REMOVE';
  // Once it's gone, the page that says so takes over.
  const remove = useMutation(trpc.sigkitt.remove.mutationOptions({ onSuccess: afterBillingChange, onError: (e) => toastError(e) }));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (sure) remove.mutate({ brandId: brand.id });
  };
  const busy = remove.isPending || remove.isSuccess;
  return (
    <Modal title={`Remove SigKitt from ${brand.name}?`} focusFirst="input" onClose={onClose} className="max-w-[440px]">
      <form onSubmit={submit} className="p-5">
        <ul className="list-disc space-y-1.5 pl-5 text-[13.5px] leading-5 text-[#4b4f4f]">
          {installed > 0 && <li>{plural(installed, 'installed signature stays', 'installed signatures stay')} in people’s emails as they are. Their links keep working.</li>}
          {liveCampaigns > 0 && <li>{plural(liveCampaigns, 'campaign stops', 'campaigns stop')}, and the banners leave every email.</li>}
          {seats > 0 && <li>{free ? 'Everyone loses their seat today.' : `${plural(seats, 'seat ends', 'seats end')} today. You get one last invoice for this month.`}</li>}
          <li>Your designs, people and numbers are kept, so you can add SigKitt back and carry on.</li>
        </ul>
        {seats > 0 && (
          <Text className="mt-4" label="Type REMOVE to carry on" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="characters" />
        )}
        <div className="mt-5 flex justify-end gap-2 max-md:flex-col-reverse">
          <Btn look="outline" className="max-md:h-11" onClick={onClose}>
            Keep SigKitt
          </Btn>
          <Btn type="submit" look="danger" className="max-md:h-11" disabled={!sure || busy}>
            {busy ? 'Removing…' : 'Remove SigKitt'}
          </Btn>
        </div>
      </form>
    </Modal>
  );
}
