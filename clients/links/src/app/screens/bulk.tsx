import { useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useSearchParams } from 'wouter';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Download, FileUp, TriangleAlert } from '@shared/components/icons';
import { toast } from 'sonner';
import { useTRPC } from '@shared/lib/trpc';
import { toastError } from '@shared/lib/errors';
import { cn, formatNumber, formatPrice } from '@shared/lib/utils';
import { useConfirm } from '@shared/components/ui/confirm-dialog';
import { Btn, CARD, Chip, EYEBROW, Modal, buttonClass } from '@shared/components/prodesk/ui';
import { CodeQr, qrFile, type QrConfig } from '@shared/components/prodesk/code-qr';
import { parseBulkRows, type BulkRow } from '@server/modules/short-links/bulk-rows';
import { slugFormatIssue, slugify } from '@server/modules/short-links/slug-format';
import { qrRisks } from '@server/modules/short-links/qr-scan';
import { useAddey } from '../addey';
import { bareUrl, plural, shortDisplay, shortUrl, toAddress } from '../format';
import { useLinksInvalidate } from '../use-invalidate';
import { csvFile, saveFile, zipFile } from '@shared/lib/files';
import { DestinationField, ShortLinkField, useDestination, useShortLink } from '../parts/link-fields';
import { LINK, LongText, Note, PageHead, Pick, Stat, Text } from '@shared/components/prodesk/page';
import { QrDesigner } from '../parts/qr-designer';
import { SmallLoading } from '@shared/components/prodesk/states';
import { SmallError } from '../parts/states';
import { useAutosave } from '../parts/use-autosave';

/** As many as the server takes at once. */
const MAX_ROWS = 500;
const MAX_FILE_MB = 1;

/** What an unfinished list is kept as in Drafts. */
export interface BulkDraft {
  text: string;
  /** Null = the brand's own style. */
  qr: QrConfig | null;
}

/** Why a row can't become a link yet; null when it can. `seen` collects the rows before it. */
export function rowProblem(row: BulkRow, seen: Set<string>): string | null {
  const url = toAddress(row.url);
  if (!url) return row.url ? 'Not a web address' : 'Missing address';
  if (row.slug) {
    const issue = slugFormatIssue(row.slug);
    if (issue) return `Short link: ${issue}`;
  }
  const key = row.slug ? `/${row.slug}` : `${row.name.toLowerCase()}|${url}`;
  if (seen.has(key)) return 'Duplicate';
  seen.add(key);
  return null;
}

export const problemsIn = (rows: readonly BulkRow[]): (string | null)[] => {
  const seen = new Set<string>();
  return rows.map((r) => rowProblem(r, seen));
};

export function BulkPage() {
  const trpc = useTRPC();
  const { brand } = useAddey();
  const [params] = useSearchParams();
  const draftId = params.get('draft');
  const look = useQuery(trpc.shortLinks.defaultQrConfig.queryOptions({ brandId: brand.id }));
  const drafts = useQuery({ ...trpc.addey.drafts.queryOptions({ brandId: brand.id }), enabled: !!draftId });
  if (look.isError || drafts.isError) {
    return (
      <SmallError
        what="this page"
        onRetry={() => {
          void look.refetch();
          if (draftId) void drafts.refetch();
        }}
      />
    );
  }
  if (look.isPending || (draftId && drafts.isPending)) return <SmallLoading />;
  const draft = drafts.data?.unfinished.find((d) => d.id === draftId);
  const start: BulkDraft = { text: '', qr: null, ...(draft?.content as Partial<BulkDraft> | undefined) };
  return <Bulk key={draftId ?? 'new'} start={start} draftId={draft?.id ?? null} look={look.data ?? {}} />;
}

/** A row after "Create": the link it became, or what was wrong with it. */
interface Made extends BulkRow {
  code?: { id: string; slug: string; nickname: string | null; destinationUrl: string | null };
  error?: string;
}

function Bulk({ start, draftId, look }: { start: BulkDraft; draftId: string | null; look: QrConfig }) {
  const trpc = useTRPC();
  const confirm = useConfirm();
  const { brand, entitlement } = useAddey();
  const { afterLinkChange } = useLinksInvalidate();
  const [, navigate] = useLocation();
  const [form, setForm] = useState(start);
  const [made, setMade] = useState<Made[] | null>(null);
  const [live, setLive] = useState(false);
  const qr = form.qr ?? look;

  // Once they're made, only the rows that still need fixing are unfinished.
  const left = made?.filter((m) => m.error);
  const text = left ? left.map(asLine).join('\n') : form.text;
  const rows = useMemo(() => parseBulkRows(text), [text]);
  const keep = useAutosave(draftId, rows.length ? { kind: 'bulk', name: `List of ${plural(rows.length, 'link')}`, content: { ...form, text } } : null);

  const create = useMutation(trpc.shortLinks.bulkCreate.mutationOptions());
  const switchOn = useMutation(trpc.shortLinks.switchOnMany.mutationOptions());
  const monthly = (n: number) => (entitlement.newLinkAmount === null ? null : formatPrice(n * entitlement.newLinkAmount, entitlement.currency));

  const make = async (items: BulkRow[]): Promise<Made[]> => {
    const result = await create.mutateAsync({
      brandId: brand.id,
      qrConfig: qr,
      items: items.map((r) => ({ destinationUrl: toAddress(r.url) ?? r.url, nickname: r.name || undefined, slug: r.slug || undefined })),
    });
    afterLinkChange();
    const errors = new Map(result.errors.map((e) => [e.row, e.error === 'Invalid URL' ? 'Not a web address' : e.error]));
    const codes = [...result.created];
    return items.map((r, i) => (errors.has(i) ? { ...r, error: errors.get(i) } : { ...r, code: codes.shift() }));
  };

  const goLive = async (codes: { id: string }[]) => {
    try {
      const { switchedOn } = await switchOn.mutateAsync({ brandId: brand.id, ids: codes.map((c) => c.id) });
      afterLinkChange();
      setLive(true);
      toast.success(`${plural(switchedOn, 'link')} switched on`);
    } catch (e) {
      toastError(e);
    }
  };
  const askGoLive = (n: number) =>
    confirm({
      title: `Switch on ${plural(n, 'link')}?`,
      description: entitlement.betaExempt
        ? 'They go live straight away. It’s free during the beta.'
        : `They go live straight away and cost ${monthly(n) ?? 'a little'} a month while they’re on. You can switch any of them off later.`,
      confirmLabel: 'Switch on',
      cancelLabel: 'Not now',
    });

  const createAll = async (thenLive: boolean) => {
    if (thenLive && !(await askGoLive(problemsIn(rows).filter((p) => !p).length))) return;
    try {
      const done = await make(rows);
      const codes = done.flatMap((m) => m.code ?? []);
      setMade(done);
      if (done.every((m) => m.code)) void keep.finish();
      if (thenLive && codes.length) await goLive(codes);
    } catch (e) {
      toastError(e);
    }
  };

  if (made) {
    return (
      <Results
        made={made}
        qr={qr}
        live={live}
        monthly={monthly}
        busy={switchOn.isPending}
        onSwitchOn={async (codes) => {
          if (await askGoLive(codes.length)) await goLive(codes);
        }}
        onFix={async (row, at) => {
          const [fixed] = await make([row]);
          if (fixed!.error) throw new Error(fixed!.error);
          const all = made.map((m, i) => (i === at ? { ...fixed!, line: m.line } : m));
          setMade(all);
          if (all.every((m) => m.code)) void keep.finish();
        }}
      />
    );
  }
  return (
    <Write
      form={form}
      rows={rows}
      look={look}
      saved={keep.saved}
      busy={create.isPending}
      monthly={monthly}
      onChange={(part) => setForm((f) => ({ ...f, ...part }))}
      onCreate={(thenLive) => void createAll(thenLive)}
      onCancel={() => {
        if (rows.length) toast('Kept in your drafts', { action: { label: 'Throw away', onClick: () => void keep.finish() } });
        navigate('/');
      }}
    />
  );
}

/** Back to how it would be pasted. */
const asLine = ({ name, url, slug }: BulkRow) =>
  [name, url, ...(slug ? [slug] : [])].map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(', ');

/* ── The list ───────────────────────────────────────────────────────────── */

function Write({
  form,
  rows,
  look,
  saved,
  busy,
  monthly,
  onChange,
  onCreate,
  onCancel,
}: {
  form: BulkDraft;
  rows: BulkRow[];
  look: QrConfig;
  saved: boolean;
  busy: boolean;
  monthly: (n: number) => string | null;
  onChange: (part: Partial<BulkDraft>) => void;
  onCreate: (thenLive: boolean) => void;
  onCancel: () => void;
}) {
  const { entitlement, free } = useAddey();
  const [from, setFrom] = useState<'paste' | 'file'>('paste');
  const [after, setAfter] = useState<'off' | 'on'>('off');
  const [styling, setStyling] = useState(false);
  const problems = useMemo(() => problemsIn(rows), [rows]);
  const good = rows.filter((_, i) => !problems[i]);
  const bad = rows.flatMap((row, i) => (problems[i] ? [{ row, problem: problems[i] }] : []));
  const qr = form.qr ?? look;
  const unreadable = qrRisks(qr).blocking;
  const mayGoLive = (entitlement.entitled || free) && !unreadable;
  const tooMany = rows.length > MAX_ROWS;
  const cost = monthly(good.length);

  return (
    <>
      <PageHead title="Bulk links" sub="Paste a list or upload a spreadsheet, and get a link and a QR for every row.">
        {saved && <span className="text-[12px] text-[#6c7272]">Saved in drafts</span>}
        <Btn look="outline" onClick={onCancel}>
          Cancel
        </Btn>
      </PageHead>
      <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-[minmax(0,1fr)_320px] lg:grid-cols-[minmax(0,1fr)_360px]">
        <section className={cn(CARD, 'p-4 md:p-5')}>
          <Pick
            label="Where the list comes from"
            value={from}
            onChange={setFrom}
            options={[
              { id: 'paste', name: 'Paste list' },
              { id: 'file', name: 'Upload CSV' },
            ]}
            className="mb-4"
          />
          {from === 'paste' ? (
            <LongText
              label="Your list"
              autoFocus
              rows={12}
              wrap="off"
              spellCheck={false}
              value={form.text}
              onChange={(e) => onChange({ text: e.target.value })}
              placeholder={'Winter menu, https://harbourcafe.com.au/winter\nBook a table, https://harbourcafe.com.au/book\nhttps://harbourcafe.com.au/wine'}
              hint={`One per line: name, address. Or just addresses. Add a third part to choose the short link. Up to ${MAX_ROWS} rows.`}
            />
          ) : (
            <Upload
              onText={(text) => {
                onChange({ text });
                setFrom('paste');
              }}
            />
          )}
          {tooMany && (
            <Note tone="red" className="mt-4">
              That’s {formatNumber(rows.length)} rows. Keep it to {MAX_ROWS} at a time.
            </Note>
          )}
          {bad.length > 0 && !tooMany && (
            <div className="mt-4 rounded-[10px] bg-[#fff7ec] px-3.5 py-3 text-[12.5px] leading-[18px] text-[#7a3d06]">
              <p className="flex gap-2 font-semibold">
                <TriangleAlert className="mt-px h-4 w-4 shrink-0 text-[#b45309]" aria-hidden />
                {bad.length === 1 ? '1 row needs a fix' : `${formatNumber(bad.length)} rows need a fix`}
              </p>
              <ul className="mt-1 space-y-0.5 pl-6">
                {bad.slice(0, 5).map(({ row, problem }) => (
                  <li key={row.line} className="truncate">
                    Line {row.line}: {problem} {(row.url || row.name) && <span className="text-[#8a5a2b]">({row.url || row.name})</span>}
                  </li>
                ))}
                {bad.length > 5 && <li>and {bad.length - 5} more</li>}
              </ul>
            </div>
          )}
        </section>

        <div className="space-y-5">
          <section aria-label="Preview" className={cn(CARD, 'p-4')}>
            <h2 className="text-[13.5px] font-semibold">{good.length ? `Preview · ${plural(good.length, 'link')}` : 'Preview'}</h2>
            {good.length ? (
              <ul className="mt-3 grid grid-cols-4 gap-2">
                {good.slice(0, 12).map((r, i) => (
                  <li key={r.line} className="min-w-0 text-center">
                    <CodeQr slug={r.slug || slugify(r.name) || `code-${i + 1}`} config={qr} size={68} className="mx-auto rounded-[6px] border border-[#eceeee]" />
                    <p className="mt-1 truncate text-[10.5px] text-[#6c7272]" title={r.name || bareUrl(r.url)}>
                      {r.name || bareUrl(r.url)}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1.5 text-[12.5px] text-[#6c7272]">Your codes show up here as you paste.</p>
            )}
            {good.length > 12 && <p className="mt-2 text-center text-[12px] text-[#6c7272]">and {formatNumber(good.length - 12)} more</p>}
          </section>

          <section className={cn(CARD, 'space-y-4 p-4')}>
            <div>
              <p className="mb-1.5 text-[12.5px] font-medium">QR style for all</p>
              <Pick
                label="QR style for all"
                value={form.qr ? 'own' : 'brand'}
                onChange={(id) => (id === 'own' ? setStyling(true) : onChange({ qr: null }))}
                options={[
                  { id: 'brand', name: 'Brand default' },
                  { id: 'own', name: form.qr ? 'Your choice' : 'Choose…' },
                ]}
              />
              {form.qr && (
                <button type="button" className={cn(LINK, 'mt-1 min-h-9 text-[12.5px] md:min-h-0')} onClick={() => setStyling(true)}>
                  Change the style
                </button>
              )}
            </div>
            <div>
              <p className="mb-1.5 text-[12.5px] font-medium">After creating</p>
              {mayGoLive ? (
                <Pick
                  label="After creating"
                  value={after}
                  onChange={setAfter}
                  options={[
                    { id: 'off', name: 'Keep off (draft)' },
                    { id: 'on', name: `Switch all on${!free && cost && good.length ? ` · ${cost}/mo` : ''}` },
                  ]}
                />
              ) : (
                <p className="text-[12.5px] leading-[18px] text-[#6c7272]">
                  {unreadable
                    ? 'They stay off: phones may not scan this style. Pick darker colours to go live.'
                    : 'They’re saved as drafts, free and switched off. Switch on the ones you want when you’re ready.'}
                </p>
              )}
            </div>
            <Btn look="app" className="h-11 w-full" disabled={busy || tooMany || good.length === 0} onClick={() => onCreate(mayGoLive && after === 'on')}>
              {busy ? 'Creating…' : good.length ? `Create ${plural(good.length, 'link')}` : 'Create links'}
            </Btn>
            {bad.length > 0 && good.length > 0 && (
              <p className="text-center text-[12px] text-[#6c7272]">You can fix the other {bad.length === 1 ? 'row' : plural(bad.length, 'row')} right after.</p>
            )}
          </section>
        </div>
      </div>

      {styling && (
        <Modal title="QR style for all" onClose={() => setStyling(false)} className="max-w-[440px]">
          <div className="p-5">
            <CodeQr slug="your-link" config={qr} size={150} className="mx-auto" />
            <div className="mt-5">
              <QrDesigner value={qr} onChange={(next) => onChange({ qr: next })} />
            </div>
            <Btn look="app" className="mt-5 h-11 w-full" onClick={() => setStyling(false)}>
              Done
            </Btn>
          </div>
        </Modal>
      )}
    </>
  );
}

function Upload({ onText }: { onText: (text: string) => void }) {
  const picker = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const read = async (file: File | undefined) => {
    if (!file) return;
    if (/\.(xlsx?|numbers|ods)$/i.test(file.name)) return setProblem('Save it as CSV first: in Excel or Google Sheets, choose File › Download or Save as › CSV.');
    if (!/\.(csv|tsv|txt)$/i.test(file.name)) return setProblem('Use a CSV file.');
    if (file.size > MAX_FILE_MB * 1024 * 1024) return setProblem(`That’s a big file. Keep it under ${MAX_FILE_MB} MB.`);
    const bytes = await file.arrayBuffer();
    let text: string;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      text = new TextDecoder('windows-1252').decode(bytes); // how older Excel saves CSV
    }
    const rows = parseBulkRows(text);
    if (!rows.length) return setProblem('There are no rows in that file.');
    setProblem(null);
    onText(text);
    toast.success(`${plural(rows.length, 'row')} read from ${file.name}`);
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        void read(e.dataTransfer.files[0]);
      }}
      className={cn('flex flex-col items-center rounded-[10px] border border-dashed px-5 py-12 text-center', over ? 'border-[#2fbdf5] bg-[#eaf7fe]' : 'border-[#c3c8c9]')}
    >
      <input
        ref={picker}
        type="file"
        accept=".csv,.tsv,.txt"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          void read(file);
        }}
      />
      <FileUp className="h-6 w-6 text-[#0e8fc7]" aria-hidden />
      <p className="mt-3 text-[14px] font-semibold">Drop a CSV here</p>
      <p className="mt-1 max-w-[320px] text-[12.5px] leading-[18px] text-[#6c7272]">With columns for the name and the address, and one for the short link if you like.</p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <Btn look="app" onClick={() => picker.current?.click()}>
          Choose a file
        </Btn>
        <Btn
          look="outline"
          onClick={() =>
            saveFile(
              csvFile('addey-example.csv', [
                ['Name', 'URL', 'Short link'],
                ['Winter menu', 'https://example.com/winter', 'winter-menu'],
                ['Book a table', 'https://example.com/book', ''],
              ]),
            )
          }
        >
          Get an example
        </Btn>
      </div>
      {problem && (
        <p role="alert" className="mt-4 text-[12.5px] text-[#b42318]">
          {problem}
        </p>
      )}
    </div>
  );
}

/* ── What came of it ────────────────────────────────────────────────────── */

const COLUMNS = 'md:grid md:grid-cols-[36px_40px_minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1.2fr)_150px] md:items-center md:gap-3';

function Results({
  made,
  qr,
  live,
  monthly,
  busy,
  onSwitchOn,
  onFix,
}: {
  made: Made[];
  qr: QrConfig;
  live: boolean;
  monthly: (n: number) => string | null;
  busy: boolean;
  onSwitchOn: (codes: { id: string }[]) => Promise<void>;
  /** Rejects with what's still wrong. */
  onFix: (row: BulkRow, at: number) => Promise<void>;
}) {
  const { entitlement, free } = useAddey();
  const [fixing, setFixing] = useState<number | null>(null);
  const codes = made.flatMap((m) => m.code ?? []);
  const bad = made.length - codes.length;
  const all = monthly(codes.length);
  return (
    <>
      <PageHead
        title={codes.length ? `${plural(codes.length, 'link')} created` : 'Nothing created yet'}
        sub={[codes.length > 0 && (live ? (codes.length === 1 ? 'It’s live.' : 'They’re live.') : 'Off until you switch them on.'), bad > 0 && (bad === 1 ? '1 row needs a fix.' : `${bad} rows need a fix.`)]
          .filter(Boolean)
          .join(' ')}
      >
        {codes.length > 0 && <DownloadAll codes={codes} qr={qr} />}
        {codes.length > 0 && !live && (entitlement.entitled || free) && !qrRisks(qr).blocking && (
          <Btn look="outline" disabled={busy} onClick={() => void onSwitchOn(codes)}>
            {busy ? 'Switching on…' : 'Switch all on'}
          </Btn>
        )}
        <Link href="/" className={buttonClass('app')}>
          Go to links
        </Link>
      </PageHead>

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="Created" value={formatNumber(codes.length)} note={live ? 'Live' : 'Off, and free'} up={codes.length > 0} />
        <Stat label="Need a fix" value={formatNumber(bad)} note={bad ? <span className="text-[#8a5200]">Fix them below</span> : 'All done'} />
        {!free && all && <Stat label={live ? 'Each month' : 'Each month if all are live'} value={all} className="max-lg:col-span-2" />}
      </div>

      <div className={cn(CARD, 'max-md:border-0')}>
        <div className={cn(EYEBROW, COLUMNS, 'rounded-t-[12px] border-b border-[#e2e4e5] bg-[#f5f6f6] px-4 py-2.5 max-md:hidden')} aria-hidden>
          <span>Row</span>
          <span>QR</span>
          <span>Name</span>
          <span>Short link</span>
          <span>Destination</span>
          <span>Result</span>
        </div>
        <ul className="max-md:space-y-2.5 md:divide-y md:divide-[#eceeee]">
          {made.map((m, i) => (
            <li key={m.line} className={cn(COLUMNS, 'px-4 py-2.5 text-[13px] max-md:rounded-[12px] max-md:border max-md:border-[#e2e4e5]', m.error && 'bg-[#fffaf2]')}>
              <span className="text-[12px] tabular-nums text-[#6c7272] max-md:hidden">{m.line}</span>
              <div className="flex items-center gap-3 md:contents">
                {m.code ? <CodeQr slug={m.code.slug} config={qr} size={36} bare /> : <span className="h-9 w-9 shrink-0 rounded-[6px] bg-[#eceeee]" aria-hidden />}
                <div className="min-w-0 flex-1 md:contents">
                  <p className="truncate font-medium">
                    {m.code ? (
                      <Link href={`/links/${m.code.id}`} className="outline-none hover:underline focus-visible:ring-2 focus-visible:ring-[#121414]">
                        {m.code.nickname}
                      </Link>
                    ) : (
                      m.name || <span className="text-[#6c7272]">No name</span>
                    )}
                  </p>
                  <p className="truncate text-[12.5px] text-[#0e7ca8]">{m.code ? shortDisplay(m.code.slug) : m.slug && shortDisplay(m.slug)}</p>
                  <p className={cn('truncate text-[12.5px]', m.error ? 'text-[#8a5200]' : 'text-[#5b6060]')}>{m.url ? `→ ${bareUrl(m.url)}` : 'No address'}</p>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 max-md:mt-2">
                <span className="min-w-0">
                  {m.error ? <Chip tone="amber">{m.error}</Chip> : <Chip tone={live ? 'green' : 'grey'}>{live ? 'Live' : 'Created · off'}</Chip>}
                </span>
                {m.error && (
                  <button type="button" className={cn(LINK, 'min-h-9 px-1 text-[12.5px]')} onClick={() => setFixing(i)}>
                    Fix
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>

      {fixing !== null && <FixRow row={made[fixing]!} onClose={() => setFixing(null)} onFix={(row) => onFix(row, fixing)} />}
    </>
  );
}

/** Every code as a picture to print, and a list of what's what. */
function DownloadAll({ codes, qr }: { codes: NonNullable<Made['code']>[]; qr: QrConfig }) {
  const [done, setDone] = useState<number | null>(null);
  const run = async () => {
    try {
      const files: File[] = [];
      for (const code of codes) {
        setDone(files.length);
        files.push(await qrFile(code.slug, qr, 'png'));
      }
      files.push(
        csvFile('links.csv', [
          ['Name', 'Short link', 'Goes to', 'Picture'],
          ...codes.map((c) => [c.nickname ?? '', shortUrl(c.slug), c.destinationUrl ?? '', `${c.slug}-qr.png`]),
        ]),
      );
      saveFile(await zipFile('addey-qr-codes.zip', files));
    } catch (e) {
      toastError(e);
    } finally {
      setDone(null);
    }
  };
  return (
    <Btn look="outline" disabled={done !== null} onClick={() => void run()}>
      <Download className="h-3.5 w-3.5" aria-hidden /> {done === null ? 'Download all QRs' : `Making ${done + 1} of ${codes.length}…`}
    </Btn>
  );
}

function FixRow({ row, onClose, onFix }: { row: Made; onClose: () => void; onFix: (row: BulkRow) => Promise<void> }) {
  const [name, setName] = useState(row.name);
  const [url, setUrl] = useState(row.url);
  const [typed, setTyped] = useState<string | null>(row.slug || null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const destination = useDestination(url);
  const link = useShortLink(typed, name);
  const ready = !!destination.url && destination.state !== 'checking' && (link.state === 'free' || link.state === 'empty');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setProblem(null);
    try {
      await onFix({ line: row.line, name: name.trim(), url: destination.url!, slug: link.slug ?? '' });
      toast.success('Fixed and created');
      onClose();
    } catch (err) {
      setProblem((err as Error).message);
      setBusy(false);
    }
  };
  return (
    <Modal title={`Fix row ${row.line}`} focusFirst="input" onClose={onClose} className="max-w-[480px]">
      <form onSubmit={(e) => void submit(e)} noValidate className="space-y-4 p-5">
        <Text label="Name (only you see this)" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        <DestinationField value={url} onChange={setUrl} destination={destination} hint="" />
        <ShortLinkField link={link} onChange={(next) => setTyped(next || null)} />
        {problem && <Note tone="red">{problem === 'Duplicate' ? 'You already have a link with this name and address.' : problem}</Note>}
        <div className="flex justify-end gap-2 max-md:flex-col-reverse">
          <Btn look="outline" className="max-md:h-11" onClick={onClose}>
            Cancel
          </Btn>
          <Btn type="submit" look="app" className="max-md:h-11" disabled={!ready || busy}>
            {busy ? 'Creating…' : destination.state === 'broken' ? 'Create anyway' : 'Create link'}
          </Btn>
        </div>
      </form>
    </Modal>
  );
}
