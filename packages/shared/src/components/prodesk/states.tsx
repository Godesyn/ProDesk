import type { ReactNode } from 'react';
import { CloudOff } from '../icons';
import { cn } from '../../lib/utils';
import { Btn } from './ui';

/** A pale tile with a small white card in it, holding an icon. */
export function ArtTile({ icon, className }: { icon: ReactNode; className?: string }) {
  return (
    <span aria-hidden className={cn('grid h-[72px] w-[72px] shrink-0 place-items-center rounded-[18px] bg-[var(--app-pale,#eef0f0)]', className)}>
      <span className="grid h-10 w-10 place-items-center rounded-[10px] bg-white text-[var(--app,#4b4f4f)] shadow-[0_4px_12px_rgba(16,40,52,.12)] [&>svg]:h-5 [&>svg]:w-5">
        {icon}
      </span>
    </span>
  );
}

/** Nothing here yet: what would be, and how to make it. */
export function Empty({
  icon,
  title,
  children,
  actions,
  note,
  className,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
  actions?: ReactNode;
  note?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('mx-auto flex max-w-[400px] flex-col items-center px-4 py-14 text-center', className)}>
      <ArtTile icon={icon} />
      <h2 className="mt-5 text-[18px] font-semibold leading-6">{title}</h2>
      <p className="mt-1.5 text-[13.5px] leading-5 text-[#6c7272]">{children}</p>
      {actions && <div className="mt-5 flex flex-wrap justify-center gap-2">{actions}</div>}
      {note && <p className="mt-4 text-[12px] text-[#6c7272]">{note}</p>}
    </div>
  );
}

/** `what` goes in "Something went wrong loading …". */
export function LoadError({ what, onRetry, children }: { what: string; onRetry: () => void; children?: ReactNode }) {
  return (
    <Empty
      icon={<CloudOff />}
      title={`Something went wrong loading ${what}`}
      actions={
        <Btn look="outline" onClick={onRetry}>
          Try again
        </Btn>
      }
    >
      {children ?? 'Check your internet connection, then try again.'}
    </Empty>
  );
}

export function Grey({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-[10px] bg-[#eef0f0]', className)} />;
}

/** The outline of a page while it loads. */
export function SmallLoading() {
  return (
    <div role="status" aria-label="Loading" className="space-y-4">
      <Grey className="h-9 w-40" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Grey key={i} className="h-[92px]" />
        ))}
      </div>
      <Grey className="h-[320px]" />
    </div>
  );
}
