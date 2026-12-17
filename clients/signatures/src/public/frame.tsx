/** Around the pages that open without an account: someone's install link, and a team's page. */
import { useEffect, type ReactNode } from 'react';
import { Unlink } from '@shared/components/icons';
import { DESK_FONT, Face, initialsOf } from '@shared/components/prodesk/ui';
import { Empty, LoadError, SmallLoading } from '@shared/components/prodesk/states';

export function PublicFrame({ brand, title, children }: { brand?: { name: string; logoUrl: string | null }; title: string; children: ReactNode }) {
  useEffect(() => {
    document.title = title;
    // These pages are for the people the link was sent to, not for search engines.
    const robots = Object.assign(document.createElement('meta'), { name: 'robots', content: 'noindex' });
    document.head.append(robots);
    return () => robots.remove();
  }, [title]);
  return (
    <div className="flex min-h-dvh flex-col bg-white text-[#121414]" style={{ fontFamily: DESK_FONT }}>
      <header className="border-b border-[#eceeee]">
        <div className="mx-auto flex h-16 max-w-[1120px] items-center gap-3 px-4 md:px-8">
          {brand && (
            <>
              <Face src={brand.logoUrl} initials={initialsOf(brand.name)} className="rounded-[8px] bg-[#4b4f4f] [&>img]:bg-white [&>img]:object-contain" />
              <span className="truncate text-[15px] font-semibold">{brand.name}</span>
            </>
          )}
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1120px] flex-1 px-4 pb-16 pt-7 md:px-8 md:pt-10">{children}</main>
      <footer className="border-t border-[#eceeee] py-5 text-center text-[12px] text-[#6c7272]">
        Signatures by{' '}
        <a href="/" className="font-medium text-[var(--app-text)] hover:underline">
          SigKitt
        </a>
        , part of ProDesk
      </footer>
    </div>
  );
}

/** Loading, gone, or not reachable right now. `gone` is the server's own words. */
export function PublicWait({ error, onRetry }: { error: { message: string; data?: { code?: string } | null } | null; onRetry: () => void }) {
  return (
    <PublicFrame title="SigKitt">
      {!error ? (
        <SmallLoading />
      ) : error.data?.code === 'NOT_FOUND' || error.data?.code === 'BAD_REQUEST' ? (
        <Empty icon={<Unlink />} title="This link isn’t active">
          {error.data.code === 'NOT_FOUND' ? error.message : 'Check that you opened the whole link, or ask for a new one.'}
        </Empty>
      ) : (
        <LoadError what="this page" onRetry={onRetry} />
      )}
    </PublicFrame>
  );
}
