import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './dialog';
import { Button } from './button';

export type ConfirmOptions = {
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Style the confirm button as a destructive action (red). */
  destructive?: boolean;
};

type ConfirmFn = (opts: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

/**
 * App-wide replacement for the native `window.confirm()`. Mounts a single
 * dialog and exposes an imperative, promise-based `confirm()` via [useConfirm]
 * so call sites stay as terse as the browser primitive they replace:
 *
 *   const confirm = useConfirm();
 *   if (!(await confirm({ title: 'Delete this draft?', destructive: true }))) return;
 */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [opts, setOpts] = useState<ConfirmOptions | null>(null);
  const [pending, setPending] = useState(false);
  const resolver = useRef<((value: boolean) => void) | null>(null);
  const cancel = useRef<HTMLButtonElement>(null);

  const confirm = useCallback<ConfirmFn>((o) => {
    setOpts(o);
    setPending(true);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const settle = useCallback((result: boolean) => {
    resolver.current?.(result);
    resolver.current = null;
    setPending(false);
    setOpts(null);
  }, []);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Dialog open={pending} onOpenChange={(open) => { if (!open) settle(false); }}>
        <DialogContent
          className="max-w-md"
          onOpenAutoFocus={(e) => {
            // The safe choice takes the cursor, so Enter never deletes by accident.
            e.preventDefault();
            const box = e.currentTarget as HTMLElement;
            cancel.current?.focus();
            // A menu that opened this hands focus back to its own button as it closes.
            setTimeout(() => {
              if (!box.contains(document.activeElement)) cancel.current?.focus();
            });
          }}
        >
          <DialogHeader>
            <DialogTitle>{opts?.title}</DialogTitle>
            {opts?.description && <DialogDescription>{opts.description}</DialogDescription>}
          </DialogHeader>
          <DialogFooter>
            <Button ref={cancel} variant="ghost" onClick={() => settle(false)}>
              {opts?.cancelLabel ?? 'Cancel'}
            </Button>
            <Button
              variant={opts?.destructive ? 'danger' : 'accent'}
              className={
                opts?.destructive
                  ? undefined
                  : 'bg-[var(--app,var(--color-accent))] hover:bg-[var(--app-dark,var(--color-accent-hover))]'
              }
              onClick={() => settle(true)}
            >
              {opts?.confirmLabel ?? 'Confirm'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): ConfirmFn {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error('useConfirm must be used within a ConfirmProvider');
  return ctx;
}
