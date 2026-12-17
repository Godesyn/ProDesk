import { ArrowLeft, CreditCard, Palette, Users, X } from '@shared/components/icons';
import { cn } from '@shared/lib/utils';
import type { Brand } from '../suite/data';
import { BillingTab } from './settings-billing';
import { BrandTab } from './settings-brand';
import type { SettingsTab } from './settings-tabs';
import { TeamTab } from './settings-team';
import { EYEBROW, IconBtn, Modal } from '@shared/components/prodesk/ui';
import type { DeskHome } from './use-desk';

export const SETTINGS_TABS = [
  { id: 'team', label: 'Team & roles', icon: Users },
  { id: 'billing', label: 'Billing & apps', icon: CreditCard },
  { id: 'brand', label: 'Brand profile', icon: Palette },
] satisfies { id: SettingsTab; label: string; icon: typeof Users }[];

export interface SettingsProps {
  tab: SettingsTab;
  brand: Brand;
  home: DeskHome;
  /** Open straight on the invite window. */
  inviting: boolean;
  isMobile: boolean;
  onTab: (tab: SettingsTab) => void;
  onClose: () => void;
  onDiscover: () => void;
  onOpenTool: (id: string) => void;
}

/** The brand's settings: a window over the page, or a page of its own on a phone. */
export function Settings(p: SettingsProps) {
  const content = !p.home.canManage && p.tab !== 'brand' ? <AdminsOnly /> : <Tab {...p} />;

  if (p.isMobile) {
    return (
      <div className="px-4 pb-8 pt-2">
        <div className="mb-4 flex items-center gap-1.5">
          <IconBtn label="Back" onClick={p.onClose} className="-ml-2 h-10 w-10">
            <ArrowLeft className="h-5 w-5" />
          </IconBtn>
          <h1 className="text-[20px] font-semibold">{SETTINGS_TABS.find((t) => t.id === p.tab)!.label}</h1>
        </div>
        {content}
      </div>
    );
  }

  return (
    <Modal title="Settings" bare focusFirst="[aria-current]" onClose={p.onClose} className="h-[min(680px,88vh)] max-w-[960px]">
      <div className="grid h-full grid-cols-[196px_minmax(0,1fr)]">
        <nav aria-label="Settings" className="border-r border-[#eceeee] bg-[#f5f6f6] p-3">
          <p className="px-2 pb-3 pt-1 text-[14px] font-semibold">Settings</p>
          <p className={cn(EYEBROW, 'px-2 pb-1.5')}>Workspace</p>
          {SETTINGS_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => p.onTab(t.id)}
              aria-current={t.id === p.tab ? 'page' : undefined}
              className={cn(
                'flex h-9 w-full items-center gap-2.5 rounded-[7px] px-2 text-left text-[12.5px] font-medium outline-none hover:bg-[#e9ebeb] focus-visible:ring-2 focus-visible:ring-[#121414]',
                t.id === p.tab && 'bg-white shadow-[0_0_0_1px_#e2e4e5] hover:bg-white',
              )}
            >
              <t.icon className="h-4 w-4 text-[#4b4f4f]" strokeWidth={1.75} /> {t.label}
            </button>
          ))}
        </nav>
        <div className="relative min-w-0 overflow-y-auto p-6">
          <IconBtn label="Close settings" onClick={p.onClose} className="absolute right-3 top-3">
            <X className="h-4 w-4" />
          </IconBtn>
          {content}
        </div>
      </div>
    </Modal>
  );
}

function Tab(p: SettingsProps) {
  if (p.tab === 'team') return <TeamTab brand={p.brand} openInvite={p.inviting} />;
  if (p.tab === 'billing') return <BillingTab brand={p.brand} home={p.home} onDiscover={p.onDiscover} />;
  return <BrandTab brand={p.brand} onOpenTool={p.onOpenTool} />;
}

function AdminsOnly() {
  return (
    <div className="py-16 text-center">
      <p className="text-[14px] font-semibold">Only the owner and admins can see this</p>
      <p className="mt-1 text-[12.5px] text-[#6c7272]">Ask them if you need something changed.</p>
    </div>
  );
}
