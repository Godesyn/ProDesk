/**
 * Fetching a web address someone typed. Whoever typed it chose where our server
 * connects, so the address is resolved first and refused if it is on our side of
 * the fence: private ranges, loopback, and link-local, where cloud metadata lives.
 *
 * Follow redirects by hand (`redirect: 'manual'`) and vet each hop again, or a
 * public address could simply redirect to a private one.
 */
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

/** A real UA: a lot of sites serve nothing at all to an unrecognised client. */
export const BOT_USER_AGENT =
  'Mozilla/5.0 (compatible; ProdeskBot/1.0; +https://prodesk.com) Chrome/124 Safari/537.36';

/** Private, loopback, link-local and other non-routable space, v4 and v6. */
function isPrivateAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) {
    const [a, b] = address.split('.').map(Number) as [number, number];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 169 && b === 254) return true; // link-local → cloud metadata
    if (a === 100 && b >= 64 && b <= 127) return true; // carrier-grade NAT
    if (a >= 224) return true; // multicast + reserved
    return false;
  }
  if (family === 6) {
    const v6 = address.toLowerCase();
    if (v6 === '::' || v6 === '::1') return true;
    if (v6.startsWith('fe80') || v6.startsWith('fc') || v6.startsWith('fd')) return true;
    // v4-mapped (::ffff:10.0.0.1) — check the embedded address, not the wrapper.
    const mapped = v6.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateAddress(mapped[1]!);
    return false;
  }
  return true; // not an IP we understand → refuse
}

export type VettedUrl =
  | { url: URL }
  /** 'unknown-host' is the only one that is the site's fault rather than the address's. */
  | { url: null; refused: 'invalid' | 'private' | 'unknown-host' };

export async function vetUrl(raw: string): Promise<VettedUrl> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { url: null, refused: 'invalid' };
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return { url: null, refused: 'invalid' };
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (isIP(host)) return isPrivateAddress(host) ? { url: null, refused: 'private' } : { url };
  try {
    const addresses = await lookup(host, { all: true });
    if (!addresses.length) return { url: null, refused: 'unknown-host' };
    // ALL of them, not the first: a name that resolves to one public and one
    // private address is a deliberate attack, not a misconfiguration.
    if (addresses.some((a) => isPrivateAddress(a.address))) return { url: null, refused: 'private' };
    return { url };
  } catch {
    return { url: null, refused: 'unknown-host' };
  }
}

/** The address, or null for anything we will not fetch. */
export const safeUrl = async (raw: string): Promise<URL | null> => (await vetUrl(raw)).url;
