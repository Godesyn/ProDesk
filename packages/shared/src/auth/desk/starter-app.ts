import { PRODESK_CLIENT } from '../../lib/client-id';

/**
 * The app someone picked before they had an account ("Explore Addey" →
 * `/signup?app=addey`). It only tailors the sign-up screens' words and prices.
 *
 * Kept in sessionStorage so it survives the Google round-trip and the trip to
 * the inbox, but not into tomorrow's unrelated visit.
 */
export type StarterApp = 'addey' | 'sigkitt';

const KEY = 'pd_starter_app';

const isStarterApp = (v: string | null): v is StarterApp => v === 'addey' || v === 'sigkitt';

/** On an app's own site there is nothing to pick: that app is the one. */
const OWN_APP: StarterApp | null =
  PRODESK_CLIENT === 'links' ? 'addey' : PRODESK_CLIENT === 'signatures' ? 'sigkitt' : null;

export function starterApp(): StarterApp | null {
  if (OWN_APP) return OWN_APP;
  try {
    const picked = new URLSearchParams(window.location.search).get('app');
    if (isStarterApp(picked)) {
      sessionStorage.setItem(KEY, picked);
      return picked;
    }
    const stored = sessionStorage.getItem(KEY);
    return isStarterApp(stored) ? stored : null;
  } catch {
    return null; // storage blocked: the screens fall back to the general wording
  }
}

/** Sign-up finished — forget the pick. */
export function clearStarterApp(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* nothing stored */
  }
}
