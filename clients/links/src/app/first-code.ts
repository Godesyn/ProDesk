/**
 * The code someone made on the public page before they had an account. It waits
 * in their browser while they sign up, then opens in "New link".
 */
import type { QrConfig } from '@server/modules/short-links/qr-config';

const KEY = 'addey:first-code';

export interface FirstCode {
  url: string;
  qr: QrConfig;
}

export function keepFirstCode(code: FirstCode) {
  try {
    localStorage.setItem(KEY, JSON.stringify(code));
  } catch {
    // Private windows can refuse. They'll just start from an empty form.
  }
}

export function firstCode(): FirstCode | null {
  try {
    const code = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<FirstCode> | null;
    return typeof code?.url === 'string' ? { url: code.url, qr: code.qr ?? {} } : null;
  } catch {
    return null;
  }
}

export function dropFirstCode() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing was kept either.
  }
}
