import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { DeskApp } from '@server/modules/desk/apps';
import { useTRPC } from '../../lib/trpc';
import { getErrorMessage, toastError } from '../../lib/errors';
import { Field } from '../../auth/desk/fields';
import { AppTile, PRODESK_APPS } from './app-tile';
import { Btn, Modal, Tick } from './ui';

/** Name a brand and start it with one app. */
export function AddBrandModal({
  app = 'addey',
  hint,
  onClose,
  onCreated,
}: {
  app?: DeskApp;
  /** Beside "Same login", on a computer. */
  hint?: string;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const addApp = useMutation(trpc.desk.addApp.mutationOptions());
  const create = useMutation({
    ...trpc.brands.create.mutationOptions(),
    onSuccess: async (brand) => {
      // "Start with …". The brand is already made, so a failure here must not
      // read as "couldn't create your brand".
      await addApp.mutateAsync({ brandId: brand.id, app }).catch(toastError);
      await qc.invalidateQueries({ queryKey: trpc.brands.mine.queryKey() });
      toast.success(`${brand.businessName} is ready`);
      onCreated(brand.id);
    },
    onError: (e) => setProblem(getErrorMessage(e)),
  });
  const busy = create.isPending || addApp.isPending;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setProblem('Give your brand a name.');
    create.mutate({ businessName: name.trim() });
  };

  return (
    <Modal title="Add a brand" focusFirst="input" onClose={onClose} className="max-w-[440px]">
      <form onSubmit={submit} className="p-5">
        <p className="text-[13px] leading-[19px] text-[#4b4f4f]">A separate workspace with its own apps, team and billing.</p>
        <div className="mt-4">
          <Field
            label="Brand name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setProblem(null);
            }}
            error={problem ?? undefined}
            maxLength={80}
            placeholder="Harbour Café"
          />
        </div>
        <p className="mb-1.5 mt-4 text-[13px] text-[#4b4f4f]">Start with</p>
        <div className="flex items-center gap-3 rounded-[8px] border border-[#121414] p-3">
          <AppTile app={app} className="h-8 w-8" />
          <span className="flex-1">
            <span className="block text-[13px] font-medium">{PRODESK_APPS[app].name}</span>
            <span className="block text-[11.5px] text-[#6c7272]">{PRODESK_APPS[app].kind} · free to build</span>
          </span>
          <Tick done />
        </div>
        <p className="mt-2 text-[12px] text-[#6c7272]">You can add {PRODESK_APPS[app === 'addey' ? 'sigkitt' : 'addey'].name} any time. More apps are coming soon.</p>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#eceeee] pt-4">
          <p className="text-[11.5px] text-[#6c7272]">
            Same login{hint && <span className="max-md:hidden"> · {hint}</span>}
          </p>
          <div className="flex gap-2 max-md:w-full max-md:[&>*]:flex-1">
            <Btn look="outline" onClick={onClose}>
              Cancel
            </Btn>
            <Btn type="submit" disabled={busy}>
              {busy ? 'Creating…' : 'Create brand'}
            </Btn>
          </div>
        </div>
      </form>
    </Modal>
  );
}
