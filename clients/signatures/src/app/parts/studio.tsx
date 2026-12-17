/**
 * The place a signature is made, whether it's someone's own or a department's. It
 * holds what's on screen until it's saved: nothing in a section counts before that.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'wouter';
import { toast } from 'sonner';
import { problemsIn } from '@server/modules/signatures/checks';
import { BLANK, type SignatureContent } from '@server/modules/signatures/content';
import type { SignatureData } from '@shared/signatures';
import { Btn, Modal } from '@shared/components/prodesk/ui';
import { toastError } from '@shared/lib/errors';
import type { Department } from '../sigkitt';
import { drawnData } from './drawn';
import { fieldNames, sectionOf } from './sections';

export interface StudioTarget {
  /** Someone's own signature, or the design everyone in a department wears. */
  kind: 'signature' | 'department';
  id: string;
  name: string;
  /** Where its list of sections is. */
  path: string;
  department: Department;
  /** What it sits on: fields nobody touched follow this when it changes. */
  base: SignatureContent;
  saved: SignatureContent;
  save: (own: SignatureContent, all: SignatureContent) => Promise<unknown>;
  /** Whose details to show while designing for a department. */
  sample?: SignatureContent;
}

interface Studio extends StudioTarget {
  /** Everything, as it's on screen. */
  content: SignatureContent;
  set: (part: SignatureContent) => void;
  /** Back to what the brand or department gives. */
  clear: (fields: (keyof SignatureContent)[]) => void;
  /** As it's drawn right now, with the campaign's banner. */
  data: SignatureData;
  problems: ReturnType<typeof problemsIn>;
  changed: (keyof SignatureContent)[];
  undo: (() => void) | null;
  redo: (() => void) | null;
  saving: boolean;
  /** Saves, then goes to `to`. Stays put when it fails. */
  commit: (to?: string) => Promise<void>;
  discard: () => void;
  /** Goes there, after asking when something isn't saved. */
  leave: (to: string) => void;
}

const Ctx = createContext<Studio | null>(null);

export function useStudio(): Studio {
  const studio = useContext(Ctx);
  if (!studio) throw new Error('useStudio is only for screens inside <StudioProvider>');
  return studio;
}

/* ── Undo and redo ──────────────────────────────────────────────────────── */

interface History {
  past: SignatureContent[];
  now: SignatureContent;
  future: SignatureContent[];
  /** What the last change touched, so a typed word is one step and not eleven. */
  last: { fields: string; at: number };
}
type Step = { do: 'set'; next: SignatureContent; fields: string } | { do: 'undo' } | { do: 'redo' } | { do: 'start'; now: SignatureContent };

const start = (now: SignatureContent): History => ({ past: [], now, future: [], last: { fields: '', at: 0 } });

function step(h: History, s: Step): History {
  if (s.do === 'start') return start(s.now);
  if (s.do === 'undo') {
    const now = h.past.at(-1);
    return now ? { past: h.past.slice(0, -1), now, future: [h.now, ...h.future], last: { fields: '', at: 0 } } : h;
  }
  if (s.do === 'redo') {
    const [now, ...future] = h.future;
    return now ? { past: [...h.past, h.now], now, future, last: { fields: '', at: 0 } } : h;
  }
  const at = Date.now();
  const sameWord = s.fields === h.last.fields && at - h.last.at < 900;
  return { past: sameWord ? h.past : [...h.past, h.now].slice(-60), now: s.next, future: [], last: { fields: s.fields, at } };
}

/* ── Kept on this device until it's saved ───────────────────────────────── */

const keptUnder = (target: StudioTarget) => `sigkitt:unsaved:${target.kind}:${target.id}`;

function kept(target: StudioTarget): SignatureContent | null {
  try {
    return JSON.parse(localStorage.getItem(keptUnder(target)) ?? 'null') as SignatureContent | null;
  } catch {
    return null;
  }
}

const same = (a: unknown, b: unknown) => (a || null) === (b || null);
const differing = (a: SignatureContent, b: SignatureContent) =>
  [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !same(a[k as keyof SignatureContent], b[k as keyof SignatureContent])) as (keyof SignatureContent)[];

export function StudioProvider({ target, children }: { target: StudioTarget; children: ReactNode }) {
  const [at, navigate] = useLocation();
  const [history, go] = useReducer(step, null, () => start(kept(target) ?? target.saved));
  const [saving, setSaving] = useState(false);
  const [asking, setAsking] = useState<string | null>(null);

  const own = history.now;
  const content = useMemo(() => ({ ...target.base, ...own }), [target.base, own]);
  const before = useMemo(() => ({ ...target.base, ...target.saved }), [target.base, target.saved]);
  const changed = useMemo(() => differing(content, before), [content, before]);
  const { campaign } = target.department;
  const data = useMemo(() => drawnData({ ...content, ...target.sample }, campaign), [content, target.sample, campaign]);

  const [foundKept] = useState(() => changed.length > 0);
  useEffect(() => {
    if (foundKept) toast('We kept the changes you hadn’t saved yet');
  }, [foundKept]);
  useEffect(() => {
    const key = keptUnder(target);
    try {
      if (changed.length) localStorage.setItem(key, JSON.stringify(own));
      else localStorage.removeItem(key);
    } catch {
      // A full or closed storage only costs the safety net.
    }
    // Only what's typed matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [own, changed.length]);

  // Saved somewhere else meanwhile, and nothing here to lose: show that.
  const lastSaved = useRef(target.saved);
  useEffect(() => {
    const untouched = !differing({ ...target.base, ...own }, { ...target.base, ...lastSaved.current }).length;
    lastSaved.current = target.saved;
    if (untouched && changed.length) go({ do: 'start', now: target.saved });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target.saved]);

  const set = useCallback((part: SignatureContent) => go({ do: 'set', next: { ...ownNow.current, ...part }, fields: Object.keys(part).join() }), []);
  const ownNow = useRef(own);
  ownNow.current = own;
  const clear = useCallback((fields: (keyof SignatureContent)[]) => {
    const next = { ...ownNow.current };
    for (const field of fields) delete next[field];
    go({ do: 'set', next, fields: `-${fields.join()}` });
  }, []);

  const commit = async (to?: string) => {
    // Saving a department's design again would ask everyone to copy theirs.
    if (!changed.length) return to ? navigate(to) : undefined;
    setSaving(true);
    try {
      await target.save(own, content);
      localStorage.removeItem(keptUnder(target));
      if (to) navigate(to);
    } catch (e) {
      toastError(e);
      throw e;
    } finally {
      setSaving(false);
    }
  };
  const discard = () => go({ do: 'start', now: target.saved });
  const leave = (to: string) => (changed.length ? setAsking(to) : navigate(to));

  // The menu and every other link ask too, before anything on the page hears of the click.
  const dirty = changed.length > 0;
  useEffect(() => {
    if (!dirty) return;
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element).closest?.('a[href]') as HTMLAnchorElement | null;
      if (!link || link.target === '_blank' || link.origin !== window.location.origin || link.pathname === at) return;
      e.preventDefault();
      e.stopPropagation();
      setAsking(link.pathname + link.search);
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [dirty, at]);

  return (
    <Ctx.Provider
      value={{
        ...target,
        content,
        set,
        clear,
        data,
        problems: problemsIn(content),
        changed,
        undo: history.past.length ? () => go({ do: 'undo' }) : null,
        redo: history.future.length ? () => go({ do: 'redo' }) : null,
        saving,
        commit: (to) => commit(to).catch(() => {}),
        discard,
        leave,
      }}
    >
      {children}
      {asking && (
        <LeaveModal
          changed={changed}
          saving={saving}
          onKeep={() => setAsking(null)}
          onDiscard={() => {
            discard();
            setAsking(null);
            navigate(asking);
          }}
          onSave={() =>
            void commit(asking)
              .then(() => setAsking(null))
              .catch(() => setAsking(null))
          }
        />
      )}
    </Ctx.Provider>
  );
}

const listed = (words: string[]) =>
  words.length < 3 ? words.join(' and ') : `${words.slice(0, 2).join(', ')} and ${words.length - 2} more`;

function LeaveModal({
  changed,
  saving,
  onKeep,
  onDiscard,
  onSave,
}: {
  changed: (keyof SignatureContent)[];
  saving: boolean;
  onKeep: () => void;
  onDiscard: () => void;
  onSave: () => void;
}) {
  const sections = [...new Set(changed.map((field) => sectionOf(field).name))];
  return (
    <Modal title="Leave without saving?" onClose={onKeep} className="max-w-[440px]">
      <div className="p-5">
        <p className="text-[13.5px] leading-5 text-[#4b4f4f]">
          You changed {listed(fieldNames(changed))} in {listed(sections)}. These changes aren’t in your signature yet.
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-2 max-md:flex-col-reverse">
          <Btn look="danger" className="max-md:h-11 md:mr-auto" disabled={saving} onClick={onDiscard}>
            Discard
          </Btn>
          <Btn look="outline" className="max-md:h-11" disabled={saving} onClick={onKeep}>
            Keep editing
          </Btn>
          <Btn look="app" className="max-md:h-11" disabled={saving} onClick={onSave}>
            {saving ? 'Saving…' : 'Save & go'}
          </Btn>
        </div>
      </div>
    </Modal>
  );
}

/** The value of one field as it would be drawn, never undefined. */
export const valueOf = <K extends keyof SignatureContent>(content: SignatureContent, field: K) => (content[field] ?? BLANK[field]) as NonNullable<SignatureContent[K]>;
