/** What the ProDesk home knows about each app it can open. */
import type { DeskApp } from '@server/modules/desk/apps';
import type { ProdeskAppId } from '@shared/components/prodesk/app-tile';
import { APPS, type SuiteApp } from '../suite/data';

/** Ours to open today, in the order they are offered. */
export const OPEN_APPS: DeskApp[] = ['addey', 'sigkitt'];
export const COMING_SOON: ProdeskAppId[] = ['verdict', 'services', 'brand-kit', 'shop', 'squeeze', 'people'];

export const isDeskApp = (id: string): id is DeskApp => (OPEN_APPS as string[]).includes(id);

/** The id each app has in the older catalogue (suite/data.ts), which knows where it lives. */
export const SUITE_ID: Record<DeskApp, string> = { addey: 'url-qr', sigkitt: 'signatures' };

export const ABOUT: Record<DeskApp, { ticks: string[]; unit: string; price: 'addeyLiveCode' | 'sigkittPerson' }> = {
  addey: {
    ticks: ['Edit destinations any time', 'Forever QR for a link or PDF', 'Campaigns that switch themselves', 'Live click analytics'],
    unit: 'live code',
    price: 'addeyLiveCode',
  },
  sigkitt: {
    ticks: ['One design for the whole team', 'Banners you can change later', 'Works in Gmail, Outlook and Apple Mail', 'See every click'],
    unit: 'person',
    price: 'sigkittPerson',
  },
};

/**
 * Tools from the ProDesk that came before this design. They still work and people
 * still use them, so they stay reachable until their new versions open.
 */
export const EARLIER_TOOLS: SuiteApp[] = [
  'strategy',
  'brand-hub',
  'product-hub',
  'info-hub',
  'documents',
  'quotes',
  'reviews',
  'logo',
].flatMap((id) => APPS.find((a) => a.id === id) ?? []);
