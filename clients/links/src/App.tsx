import { lazy } from 'react';
import { AppSite } from '@shared/pages/desk/app-site';
import { useLinksRealtime } from './app/realtime';
import { LINKS_BRAND_PERMISSIONS } from './app/use-context';

const AddeyLanding = lazy(() => import('./marketing/landing').then((m) => ({ default: m.AddeyLanding })));
const AddeyApp = lazy(() => import('./app/AddeyApp').then((m) => ({ default: m.AddeyApp })));

/** Addey: short links and QR codes. */
export function App() {
  useLinksRealtime();
  return <AppSite app="addey" permissions={LINKS_BRAND_PERMISSIONS} landing={AddeyLanding} work={AddeyApp} />;
}
