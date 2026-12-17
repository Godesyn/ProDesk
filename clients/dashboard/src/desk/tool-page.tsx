import { lazy, Suspense, type CSSProperties, type ReactNode } from 'react';
import { APPS, type Brand, type SuiteApp } from '../suite/data';
import { ToastHost } from '../suite/ui';
import type { ToolId } from './places';

/**
 * The tools that were here before this design and live inside this site. Each is
 * loaded only when someone opens it, and keeps its own look until it is redrawn.
 */
const BrandKit = lazy(() => import('../suite/brand').then((m) => ({ default: m.BrandKitTool })));
const Company = lazy(() => import('../suite/company').then((m) => ({ default: m.CompanyTool })));
const Products = lazy(() => import('../suite/products').then((m) => ({ default: m.ProductsTool })));
const Documents = lazy(() => import('../suite/documents').then((m) => ({ default: m.DocumentsTool })));
const Strategy = lazy(() => import('../suite/strategy').then((m) => ({ default: m.StrategyTool })));
const Support = lazy(() => import('../suite/support').then((m) => ({ default: m.SupportTool })));

/** Our own header and tab bar on a phone, which the older screens leave room for. */
const PHONE_BARS = 120;
const TOP_GAP = 16;

/** Their old frame: base type and colours, on the new canvas. */
function Old({ isMobile, children }: { isMobile: boolean; children: ReactNode }) {
  const style = {
    '--topbar-h': `${isMobile ? PHONE_BARS : TOP_GAP}px`,
    background: 'transparent',
    paddingTop: isMobile ? 0 : TOP_GAP,
  } as CSSProperties;
  return (
    <div className="pd-suite" style={style}>
      <Suspense fallback={<p className="grid min-h-[40vh] place-items-center text-[13px] text-[#6c7272]">Loading…</p>}>{children}</Suspense>
      <ToastHost />
    </div>
  );
}

export function ToolPage({
  id,
  brand,
  isMobile,
  onOpenTool,
  onBilling,
}: {
  id: ToolId;
  brand: Brand;
  isMobile: boolean;
  onOpenTool: (id: string) => void;
  onBilling: () => void;
}) {
  if (id === 'strategy') {
    return (
      <Old isMobile={isMobile}>
        <Strategy brand={brand} onOpenBilling={onBilling} />
      </Old>
    );
  }
  const app = APPS.find((a) => a.id === id)!;
  return (
    <Old isMobile={isMobile}>
      <main className="pd-page" data-tool={app.tool}>
        {id === 'brand-hub' && <BrandKit app={app} brand={brand} onOpenApp={(a: SuiteApp) => onOpenTool(a.id)} />}
        {id === 'info-hub' && <Company app={app} brand={brand} />}
        {id === 'product-hub' && <Products app={app} brand={brand} />}
        {id === 'documents' && <Documents app={app} brand={brand} />}
      </main>
    </Old>
  );
}

export function SupportPage({ brand, isMobile }: { brand: Brand; isMobile: boolean }) {
  return (
    <Old isMobile={isMobile}>
      <main className="pd-page" data-tool="support">
        <Support brand={brand} />
      </main>
    </Old>
  );
}
