import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { RouterInputs } from '@server/trpc/router';
import { useTRPC } from '@shared/lib/trpc';
import { useAddey } from '../addey';

type Draft = Omit<RouterInputs['addey']['saveDraft'], 'brandId' | 'id'>;

/**
 * Keeps unfinished work in Drafts while someone is still typing, so leaving the
 * page loses nothing. `draft` is null while there is nothing worth keeping.
 */
export function useAutosave(opened: string | null, draft: Draft | null) {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const { brand } = useAddey();
  const save = useMutation(trpc.addey.saveDraft.mutationOptions());
  const remove = useMutation(trpc.addey.removeDraft.mutationOptions());
  const [saved, setSaved] = useState(false);

  const now = draft ? JSON.stringify(draft) : null;
  const id = useRef(opened);
  /** What's stored already; at first, what the screen opened with. */
  const stored = useRef(now);
  const latest = useRef(now);
  latest.current = now;
  const finished = useRef(false);
  // One at a time: a second save has to know the id the first one was given.
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const flush = () => {
    queue.current = queue.current.then(async () => {
      const text = latest.current;
      if (finished.current || !text || text === stored.current) return;
      try {
        const row = await save.mutateAsync({ ...(JSON.parse(text) as Draft), brandId: brand.id, id: id.current ?? undefined });
        id.current = row.id;
        stored.current = text;
        setSaved(true);
        void qc.invalidateQueries(trpc.addey.drafts.pathFilter());
      } catch {
        // Tried again at the next change, and the screen still has everything.
      }
    });
    return queue.current;
  };
  const flushLatest = useRef(flush);
  flushLatest.current = flush;

  useEffect(() => {
    setSaved(false);
    const t = setTimeout(() => void flushLatest.current(), 1000);
    return () => clearTimeout(t);
  }, [now]);
  useEffect(() => () => void flushLatest.current(), []);

  return {
    /** Everything on screen is stored. */
    saved,
    /** Store what's on screen now. */
    flush,
    /** The work is done, or not wanted: take it out of Drafts. */
    finish: async () => {
      finished.current = true;
      await queue.current;
      if (!id.current) return;
      await remove.mutateAsync({ brandId: brand.id, id: id.current }).catch(() => {});
      void qc.invalidateQueries(trpc.addey.drafts.pathFilter());
    },
  };
}
