/**
 * The Strategist's three SigKitt designs in the chat: pick one, apply it to the
 * department, then undo it or email the steps to those who have to copy it again.
 * Applying goes through `sigkitt.strategist.applyDesign`, the same as SigKitt's
 * own "Generate with AI" screen, so the same checks hold.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, Loader2, Mail, RotateCcw, Sparkles, X } from '../../components/icons';
import { toast } from 'sonner';
import { Button } from '../../components/ui/button';
import { announceChange } from '../../lib/embed';
import { toastError } from '../../lib/errors';
import { useTRPC } from '../../lib/trpc';
import { cn } from '../../lib/utils';
import { generateSignatureHtml, type SignatureData } from '../../signatures';
import type { AiPendingAction } from '../../lib/ai-stream';

interface Option {
  title: string;
  why: string;
  design: Record<string, unknown>;
  preview: SignatureData;
}

const LETTERS = ['A', 'B', 'C'];
const UNDO_SECONDS = 30;
const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;

/** The signature as a picture, scaled down to the card's width. Email HTML, so it lives in a shadow root. */
function SignaturePicture({ data }: { data: SignatureData }) {
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const html = useMemo(() => generateSignatureHtml(data), [data]);
  const [fit, setFit] = useState<{ scale: number; height: number }>();
  useLayoutEffect(() => {
    const root = inner.current!.shadowRoot ?? inner.current!.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>:host{all:initial;display:block;pointer-events:none}img{max-width:100%}</style>${html}`;
    const measure = () => {
      const scale = Math.min(1, box.current!.clientWidth / Math.max(1, inner.current!.offsetWidth));
      setFit({ scale, height: inner.current!.offsetHeight * scale });
    };
    const watch = new ResizeObserver(measure);
    watch.observe(box.current!);
    watch.observe(inner.current!);
    return () => watch.disconnect();
  }, [html]);
  return (
    <div ref={box} className="w-full overflow-hidden" style={{ height: fit?.height ?? 90 }} role="img" aria-label={`Signature of ${data.fullName || 'a teammate'}`}>
      <div ref={inner} className="w-max origin-top-left" style={{ transform: fit && `scale(${fit.scale})`, visibility: fit ? undefined : 'hidden' }} />
    </div>
  );
}

export function AiSignatureOptionsCard({ action, onReject, brandId, outcome, onConfirmed }: {
  action: AiPendingAction;
  onReject: () => void;
  brandId?: string;
  outcome: 'confirmed' | 'rejected' | null | undefined;
  onConfirmed: (edits?: Record<string, unknown>) => void;
}) {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const p = action.payload as Record<string, unknown>;
  const options = (Array.isArray(p.options) ? p.options : []) as Option[];
  const departmentId = String(p.departmentId ?? '');
  const departmentName = String(p.departmentName ?? 'the team');
  const [chosen, setChosen] = useState(0);
  const [applied, setApplied] = useState<{ people: number; copyAgain: string[] } | null>(null);
  const [left, setLeft] = useState(UNDO_SECONDS);
  const [undone, setUndone] = useState(false);

  const refresh = () => {
    announceChange();
    return qc.invalidateQueries(trpc.sigkitt.pathFilter());
  };
  const apply = useMutation(trpc.sigkitt.strategist.applyDesign.mutationOptions());
  const undo = useMutation(trpc.sigkitt.departments.undoDesign.mutationOptions());
  const send = useMutation(trpc.sigkitt.people.sendSteps.mutationOptions());

  useEffect(() => {
    if (!applied || undone) return;
    const t = setInterval(() => setLeft((n) => Math.max(0, n - 1)), 1000);
    return () => clearInterval(t);
  }, [applied, undone]);

  const option = options[chosen];
  const done = outcome === 'confirmed' || !!applied;
  const rejected = outcome === 'rejected';

  const run = () => {
    if (!brandId || !option) return toast.error('Could not tell which brand this is for.');
    apply.mutate(
      { brandId, departmentId, design: option.design as never },
      {
        onSuccess: (result) => {
          setApplied(result);
          void refresh();
          onConfirmed({ applied: option.title });
        },
        onError: (e) => toastError(e),
      },
    );
  };

  return (
    <div className={cn('rounded-[var(--radius-md)] border border-[color:var(--color-border-default)] bg-card p-3', rejected && 'opacity-60')}>
      <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-ink-100">
        <Sparkles className="h-3.5 w-3.5 text-accent" /> {options.length} designs for {departmentName}
        <span className="ml-auto rounded-full bg-inset px-2 py-0.5 text-[10px] font-medium text-ink-40">
          {undone ? 'Undone' : done ? 'Applied' : rejected ? 'Dismissed' : 'Choose one'}
        </span>
      </div>

      {applied ? (
        <div className="rounded-[var(--radius-sm)] bg-inset px-2.5 py-2 text-sm text-ink-100">
          <p className="flex items-start gap-1.5">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
            <span>
              {undone
                ? `${departmentName} is back to its earlier design.`
                : `Done. ${departmentName} now has “${option?.title}”${applied.people ? `, for ${people(applied.people)}` : ''}.`}
              {!undone && applied.copyAgain.length > 0 && ` ${people(applied.copyAgain.length)} need to copy it again.`}
            </span>
          </p>
          {!undone && (
            <div className="mt-2 flex flex-wrap gap-2">
              {applied.copyAgain.length > 0 && !send.isSuccess && (
                <Button
                  variant="accent"
                  size="sm"
                  disabled={send.isPending}
                  onClick={() =>
                    send.mutate(
                      { brandId: brandId!, ids: applied.copyAgain },
                      {
                        onSuccess: ({ sent }) => {
                          void refresh();
                          toast.success(`Steps sent to ${people(sent)}`);
                        },
                        onError: (e) => toastError(e),
                      },
                    )
                  }
                >
                  {send.isPending ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <Mail className="mr-1 h-3.5 w-3.5" />}
                  Send them the steps
                </Button>
              )}
              {send.isSuccess && <span className="self-center text-xs text-ink-60">Steps sent.</span>}
              {left > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={undo.isPending}
                  onClick={() =>
                    undo.mutate(
                      { brandId: brandId!, departmentId },
                      {
                        onSuccess: () => {
                          setUndone(true);
                          void refresh();
                        },
                        onError: (e) => toastError(e),
                      },
                    )
                  }
                >
                  <RotateCcw className="mr-1 h-3.5 w-3.5" /> Undo · {left} s
                </Button>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2" role="radiogroup" aria-label="Designs">
          {options.map((o, i) => {
            const picked = i === chosen;
            return (
              <button
                key={o.title + i}
                type="button"
                role="radio"
                aria-checked={picked}
                disabled={!!outcome || apply.isPending}
                onClick={() => setChosen(i)}
                className={cn(
                  'block w-full rounded-[var(--radius-sm)] border bg-white p-2 text-left transition-colors disabled:cursor-default',
                  picked && !outcome ? 'border-accent ring-1 ring-accent' : 'border-[color:var(--color-border-default)] hover:border-ink-40',
                )}
              >
                <SignaturePicture data={o.preview} />
                <div className="mt-2 flex items-start gap-2 border-t border-[color:var(--color-border-default)] pt-2">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-inset text-[11px] font-semibold text-ink-100">{LETTERS[i]}</span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-medium text-ink-100">{o.title}</span>
                    <span className="block text-[12px] leading-4 text-ink-60">{o.why}</span>
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {!done && !rejected && (
        <div className="mt-2 flex items-center justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={onReject} disabled={apply.isPending}>
            Dismiss
          </Button>
          <Button variant="accent" size="sm" onClick={run} disabled={apply.isPending || !option || !brandId}>
            {apply.isPending ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <Check className="mr-1 h-3.5 w-3.5" />}
            Apply {LETTERS[chosen]} to {departmentName}
            {Number(p.people) ? ` (${Number(p.people)})` : ''}
          </Button>
        </div>
      )}
      {done && !applied && (
        <p className="mt-2 flex items-center gap-1 text-xs font-medium text-accent">
          <Check className="h-3.5 w-3.5" /> Applied
        </p>
      )}
      {rejected && (
        <p className="mt-2 flex items-center justify-end gap-1 text-xs font-medium text-ink-40">
          <X className="h-3.5 w-3.5" /> Dismissed
        </p>
      )}
    </div>
  );
}
