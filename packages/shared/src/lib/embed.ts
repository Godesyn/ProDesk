/**
 * A frontend running inside the dashboard's app modal (an iframe — see the
 * dashboard's AppModal). The suite is the parent page there, so anything that
 * would load the suite or sign out inside the frame asks the parent to close
 * the modal instead.
 */
import { useEffect } from 'react';
import { PRODESK_ORIGINS, originUrl } from './origins';

export const IS_EMBEDDED =
  typeof window !== 'undefined' && window.parent !== window;

export const SUITE_MESSAGE = 'prodesk:suite';
export interface SuiteMessage {
  type: typeof SUITE_MESSAGE;
  /**
   * `at`: which page of the app is open now, so ProDesk's Strategist can answer about it.
   * `refresh` goes the other way, from ProDesk to the app: something changed, read it again.
   */
  action: 'close' | 'signout' | 'at' | 'refresh';
  /** Dashboard path to route to after closing (e.g. '/app/info-hub'), or for `at` the app's own path. */
  path?: string;
}

/** Tell the dashboard (the parent page) to close the app modal. */
export function postToSuite(action: SuiteMessage['action'], path?: string) {
  const msg: SuiteMessage = { type: SUITE_MESSAGE, action, path };
  window.parent.postMessage(msg, originUrl(PRODESK_ORIGINS.dashboard));
}

const CHANGED = 'prodesk:changed';

/** Something changed from outside the open app (e.g. the Strategist acted): ProDesk has it read again. */
export function announceChange() {
  window.dispatchEvent(new Event(CHANGED));
}

/** ProDesk's side of `announceChange`. */
export function useOnChange(run: () => void) {
  useEffect(() => {
    addEventListener(CHANGED, run);
    return () => removeEventListener(CHANGED, run);
  }, [run]);
}

/** Inside ProDesk, reads everything again when ProDesk says something changed. */
export function useRefreshFromSuite(refresh: () => void) {
  useEffect(() => {
    if (!IS_EMBEDDED) return;
    const listen = (e: MessageEvent) => {
      const message = e.data as Partial<SuiteMessage> | null;
      if (e.source === window.parent && e.origin === originUrl(PRODESK_ORIGINS.dashboard) && message?.type === SUITE_MESSAGE && message.action === 'refresh') refresh();
    };
    addEventListener('message', listen);
    return () => removeEventListener('message', listen);
  }, [refresh]);
}

/** Inside ProDesk, keeps it told which page of the app is open. */
export function useTellSuiteWhere(path: string) {
  useEffect(() => {
    if (IS_EMBEDDED) postToSuite('at', path);
  }, [path]);
}

/** Is `origin` (a MessageEvent origin) one of our own frontends? */
export function isProdeskOrigin(origin: string): boolean {
  return Object.values(PRODESK_ORIGINS).some((h) => !!h && originUrl(h) === origin);
}

const OVERLAY = '[role="dialog"],[role="alertdialog"],[role="menu"],[role="listbox"]';

/**
 * Escape inside the frame closes the modal — focus there never reaches the
 * dashboard's own Esc handler. Skipped when the app has an overlay open (seen in
 * the capture phase, before it unmounts) or something else consumed the key.
 */
export function useEmbedEscape() {
  useEffect(() => {
    if (!IS_EMBEDDED) return;
    let overlayOpen = false;
    const capture = (e: KeyboardEvent) => {
      if (e.key === 'Escape') overlayOpen = !!document.querySelector(OVERLAY);
    };
    const bubble = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !overlayOpen && !e.defaultPrevented) postToSuite('close');
    };
    window.addEventListener('keydown', capture, true);
    window.addEventListener('keydown', bubble);
    return () => {
      window.removeEventListener('keydown', capture, true);
      window.removeEventListener('keydown', bubble);
    };
  }, []);
}
