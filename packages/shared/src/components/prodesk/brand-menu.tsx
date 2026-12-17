import { useState, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, Check, LogOut, Plus } from '../icons';
import type { DeskApp } from '@server/modules/desk/apps';
import { useTRPC } from '../../lib/trpc';
import { toastError } from '../../lib/errors';
import { PRODESK_ORIGINS } from '../../lib/origins';
import { signOut, useCurrentUser } from '../../auth/auth-context';
import { useCrossAppOpen } from '../../auth/use-cross-app';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';
import { AddBrandModal } from './add-brand';

/**
 * Which brand you're in, for an app open on its own address. Inside ProDesk its
 * sidebar does all of this, so apps leave it out there. `children` is the button.
 */
export function BrandMenu({
  app,
  brandId,
  brands,
  onSwitched,
  children,
}: {
  app: DeskApp;
  brandId: string;
  brands: { id: string; businessName: string }[];
  onSwitched: () => void;
  children: ReactNode;
}) {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const openCrossApp = useCrossAppOpen();
  const { data: user } = useCurrentUser();
  const [adding, setAdding] = useState(false);
  const change = useMutation({
    ...trpc.auth.switchContext.mutationOptions(),
    onSuccess: () => {
      onSwitched();
      // Everything on screen belongs to the brand we just left.
      return qc.invalidateQueries();
    },
    onError: (e) => toastError(e),
  });
  const switchTo = (entityId: string) => change.mutate({ type: 'brand', entityId });

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuLabel className="truncate">{user?.email}</DropdownMenuLabel>
          {brands.map((b) => (
            <DropdownMenuItem key={b.id} onSelect={() => b.id !== brandId && switchTo(b.id)}>
              <span className="min-w-0 flex-1 truncate">{b.businessName}</span>
              {b.id === brandId && <Check className="h-4 w-4" aria-label="You’re here" />}
            </DropdownMenuItem>
          ))}
          <DropdownMenuItem onSelect={() => setAdding(true)}>
            <Plus className="h-4 w-4" /> Add a brand
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => void openCrossApp(PRODESK_ORIGINS.dashboard, '/')}>
            <ArrowUpRight className="h-4 w-4" /> Open ProDesk
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => void signOut()}>
            <LogOut className="h-4 w-4" /> Log out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {adding && (
        <AddBrandModal
          app={app}
          onClose={() => setAdding(false)}
          onCreated={(id) => {
            setAdding(false);
            switchTo(id);
          }}
        />
      )}
    </>
  );
}
