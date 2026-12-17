import { createContext, useContext, useState, type FormEvent, type ReactNode } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useTRPC } from '@shared/lib/trpc';
import { toastError } from '@shared/lib/errors';
import { useConfirm } from '@shared/components/ui/confirm-dialog';
import { Btn, Modal } from '@shared/components/prodesk/ui';
import { useLinksInvalidate } from '../use-invalidate';
import { plural, shortDisplay } from '../format';
import { codeName, useGoLive, type Switchable } from './go-live';
import { Note, Text } from '@shared/components/prodesk/page';

type Deletable = Switchable & { isActive: boolean; clickCount: number };
type Ask = (code: Deletable, onDeleted?: () => void) => void;

const Ctx = createContext<Ask>(() => {});
export const useDeleteCode = () => useContext(Ctx);

/** Deleting can't be undone, so a live code people have used takes typing a word. */
export function DeleteCodeProvider({ children }: { children: ReactNode }) {
  const trpc = useTRPC();
  const confirm = useConfirm();
  const { afterCampaignChange } = useLinksInvalidate();
  const [asking, setAsking] = useState<{ code: Deletable; onDeleted?: () => void } | null>(null);
  const remove = useMutation({
    ...trpc.shortLinks.remove.mutationOptions(),
    onSuccess: () => {
      toast.success('Deleted');
      afterCampaignChange();
    },
    onError: (e) => toastError(e),
  });

  const ask: Ask = (code, onDeleted) => {
    if (code.isActive && code.clickCount > 0) return setAsking({ code, onDeleted });
    void confirm({
      title: `Delete “${codeName(code)}”?`,
      description: `${shortDisplay(code.slug)} stops working for good, and so does anything printed with it. This can’t be undone.`,
      confirmLabel: 'Delete',
      cancelLabel: 'Keep it',
      destructive: true,
    }).then((sure) => sure && remove.mutate({ id: code.id }, { onSuccess: onDeleted }));
  };

  return (
    <Ctx.Provider value={ask}>
      {children}
      {asking && (
        <TypeToDelete
          code={asking.code}
          busy={remove.isPending}
          onClose={() => setAsking(null)}
          onDelete={() =>
            remove.mutate(
              { id: asking.code.id },
              {
                onSuccess: () => {
                  setAsking(null);
                  asking.onDeleted?.();
                },
              },
            )
          }
        />
      )}
    </Ctx.Provider>
  );
}

function TypeToDelete({ code, busy, onClose, onDelete }: { code: Deletable; busy: boolean; onClose: () => void; onDelete: () => void }) {
  const { switchOff } = useGoLive();
  const [typed, setTyped] = useState('');
  const sure = typed.trim().toUpperCase() === 'DELETE';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (sure) onDelete();
  };
  return (
    <Modal title={`Delete “${codeName(code)}”?`} focusFirst="input" onClose={onClose} className="max-w-[440px]">
      <form onSubmit={submit} className="p-5">
        <p className="text-[13.5px] leading-5 text-[#4b4f4f]">
          This code has been used {plural(code.clickCount, 'time')}. Printed copies will show “This code isn’t active any more”.
        </p>
        <Note className="mt-4" title="Switch it off instead?">
          A code that’s off keeps its link and can come back within 30 days. Deleting can’t be undone.
        </Note>
        <Text
          className="mt-4"
          label="Type DELETE to confirm"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
        />
        <div className="mt-5 flex justify-end gap-2 max-md:flex-col-reverse">
          <Btn type="submit" look="danger" className="max-md:h-11" disabled={!sure || busy}>
            {busy ? 'Deleting…' : 'Delete code'}
          </Btn>
          <Btn
            className="max-md:h-11"
            onClick={() => {
              onClose();
              void switchOff(code);
            }}
          >
            Switch off instead
          </Btn>
        </div>
      </form>
    </Modal>
  );
}
