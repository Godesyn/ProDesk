import { useState } from 'react';
import { Link, useLocation, useSearchParams } from 'wouter';
import { useQuery } from '@tanstack/react-query';
import { Copy, CopyPlus, Ellipsis, ExternalLink, History, Pencil, QrCode, Share2, Trash2 } from '@shared/components/icons';
import { useTRPC } from '@shared/lib/trpc';
import { cn } from '@shared/lib/utils';
import { Btn, CARD, Chip, EYEBROW, IconBtn, Switch, buttonClass } from '@shared/components/prodesk/ui';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@shared/components/ui/dropdown-menu';
import { isDown } from '@server/modules/short-links/code-state';
import { useAddey } from '../addey';
import { bareUrl, dayMonth, dayTime, pageOf, shortDisplay, shortUrl, type CodeDetail } from '../format';
import { copyLink, shareQr } from '../parts/actions';
import { CodeChip } from '../parts/code-chip';
import { CodeNumbers } from '../parts/code-numbers';
import { useDeleteCode } from '../parts/delete-code';
import { ChangeDestination, EditDetails, EditStyle } from '../parts/edit-code';
import { codeName, useGoLive } from '../parts/go-live';
import { LINK, NOTE_LINK, Note, PageHead } from '@shared/components/prodesk/page';
import { QrPreview } from '../parts/qr-designer';
import { QrReady } from '../parts/qr-ready';
import { Empty, SmallLoading } from '@shared/components/prodesk/states';
import { SmallError } from '../parts/states';

export function LinkDetailPage({ id }: { id: string }) {
  const trpc = useTRPC();
  const code = useQuery({ ...trpc.shortLinks.byId.queryOptions({ id }), retry: false });
  if (code.isPending) return <SmallLoading />;
  if (code.data?.kind === 'link') return <Detail code={code.data} />;
  return code.isError && code.error.data?.code !== 'NOT_FOUND' && code.error.data?.code !== 'FORBIDDEN' ? (
    <SmallError what="this link" onRetry={() => void code.refetch()} />
  ) : (
    <Empty
      icon={<QrCode />}
      title="We can’t find that link"
      actions={
        <Link href="/" className={buttonClass('outline')}>
          All links
        </Link>
      }
    >
      It may have been deleted, or it belongs to another brand.
    </Empty>
  );
}

function Detail({ code }: { code: CodeDetail }) {
  const { canEdit, timeZone } = useAddey();
  const { switchOn, switchOff, busy } = useGoLive();
  const deleteCode = useDeleteCode();
  const [, navigate] = useLocation();
  // `?style` opens the design, `?made` says it was saved a moment ago.
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState<'where' | 'details' | 'style' | null>(canEdit && params.has('style') ? 'style' : null);
  const close = () => {
    setOpen(null);
    if (params.has('style')) setParams({}, { replace: true });
  };
  const name = codeName(code);

  return (
    <>
      {params.has('made') && <QrReady code={code} onDone={() => setParams({}, { replace: true })} />}
      <PageHead
        title={name}
        chip={<CodeChip code={code} />}
        sub={
          <>
            <button type="button" className={LINK} onClick={() => void copyLink(code.slug)} title="Copy">
              {shortDisplay(code.slug)}
            </button>{' '}
            · created {dayMonth(code.createdAt, timeZone)}
            {code.createdBy && ` by ${code.createdBy}`}
          </>
        }
      >
        {canEdit && (
          <label className="flex items-center gap-1 text-[13px] font-medium">
            {code.isActive ? 'Live' : 'Off'}
            <Switch
              on={code.isActive}
              disabled={busy === code.id}
              label={`${name} is ${code.isActive ? 'live' : 'off'}`}
              onChange={(on) => (on ? switchOn(code) : void switchOff(code))}
            />
          </label>
        )}
        <Btn look="outline" onClick={() => void copyLink(code.slug)}>
          <Copy className="h-3.5 w-3.5" aria-hidden />
          <span>
            Copy<span className="max-md:sr-only"> link</span>
          </span>
        </Btn>
        {canEdit && (
          <>
            <Link href={`/new?from=${code.id}`} className={buttonClass('app')}>
              <CopyPlus className="h-3.5 w-3.5" aria-hidden /> Duplicate
            </Link>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <IconBtn label="More" className="md:h-9 md:w-9">
                  <Ellipsis className="h-4 w-4" />
                </IconBtn>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem onSelect={() => setOpen('details')}>
                  <Pencil className="h-4 w-4" /> Edit name and tags
                </DropdownMenuItem>
                <DropdownMenuItem destructive onSelect={() => deleteCode(code, () => navigate('/', { replace: true }))}>
                  <Trash2 className="h-4 w-4" /> Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        )}
      </PageHead>

      {isDown(code) && (
        <Note
          tone="red"
          className="mb-5"
          title={`This page has been down since ${dayTime(code.failingSince!, timeZone)}`}
          action={
            canEdit && (
              <button type="button" className={NOTE_LINK} onClick={() => setOpen('where')}>
                Change destination →
              </button>
            )
          }
        >
          {bareUrl(code.destinationUrl!)} isn’t opening{code.failure ? ` (${code.failure})` : ''}. People who scan see a page with your website and phone
          number until it’s back.
        </Note>
      )}

      <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-[280px_minmax(0,1fr)] lg:grid-cols-[320px_minmax(0,1fr)]">
        <div className="space-y-5">
          <section aria-label="QR code" className={cn(CARD, 'p-4')}>
            <QrPreview slug={code.slug} config={code.qrConfig ?? {}} />
            <div className="mt-2 flex gap-2 [&>*]:flex-1">
              {canEdit && (
                <Btn look="ghost" onClick={() => setOpen('style')}>
                  Edit style
                </Btn>
              )}
              <Btn look="ghost" className="md:hidden" onClick={() => void shareQr(code.slug, code.qrConfig)}>
                <Share2 className="h-4 w-4" aria-hidden /> Share
              </Btn>
            </div>
          </section>
          <WhereItGoes code={code} onChange={canEdit ? () => setOpen('where') : undefined} />
          {code.tags.length > 0 && (
            <p className="flex flex-wrap gap-1.5">
              {code.tags.map((t) => (
                <Chip key={t}>{t}</Chip>
              ))}
            </p>
          )}
        </div>
        <CodeNumbers code={code} />
      </div>

      {open === 'where' && <ChangeDestination code={code} onClose={close} />}
      {open === 'details' && <EditDetails code={code} onClose={close} />}
      {open === 'style' && <EditStyle code={code} onClose={close} />}
    </>
  );
}

function WhereItGoes({ code, onChange }: { code: CodeDetail; onChange?: () => void }) {
  const { timeZone } = useAddey();
  return (
    <section aria-label="Destination" className={cn(CARD, 'p-4')}>
      <h2 className="text-[13.5px] font-semibold leading-5">Goes to</h2>
      <p className="mt-2 break-all rounded-[8px] bg-[#f5f6f6] px-3 py-2.5 text-[13px] leading-[18px]">{code.destinationUrl}</p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        {onChange && (
          <Btn look="app" onClick={onChange}>
            Change destination
          </Btn>
        )}
        <a
          href={code.isActive ? shortUrl(code.slug) : code.destinationUrl!}
          target="_blank"
          rel="noreferrer"
          className={buttonClass('outline')}
        >
          {code.isActive ? 'Test link' : 'See the page'} <ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </a>
      </div>
      <h3 className={cn(EYEBROW, 'mt-5')}>History</h3>
      {code.history.length > 1 ? (
        <ol className="mt-2 space-y-2.5">
          {code.history.map((h, i) => (
            <li key={h.id} className="flex gap-2.5 text-[12.5px] leading-[18px]">
              <span
                aria-hidden
                className={cn('mt-[5px] h-2 w-2 shrink-0 rounded-full', i === 0 ? 'bg-[#2fbdf5]' : 'border border-[#b9bfc0]')}
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium" title={h.url}>
                  {i === 0 && 'Now → '}
                  {pageOf(h.url)}
                </span>
                <span className="text-[#6c7272]">
                  {dayMonth(h.at, timeZone)}
                  {h.by && ` · ${h.by}`}
                </span>
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-2 flex gap-2 text-[12.5px] leading-[18px] text-[#6c7272]">
          <History className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          No changes yet. Every time you change where this code goes, it’s listed here with who did it.
        </p>
      )}
    </section>
  );
}
