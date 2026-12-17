import { env } from '@prodesk/server-shared/lib/env';

/** Addey's own site, where a signed-in visitor or a curious one belongs. */
export function appOrigin(): string {
  const host = env.VITE_LINKS_PRODESK_ORIGIN;
  if (/^https?:\/\//.test(host)) return host;
  return `${host.includes('localhost') || host.includes('127.0.0.1') ? 'http' : 'https'}://${host}`;
}
