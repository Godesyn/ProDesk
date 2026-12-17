/** What each address inside ProDesk shows. Pure, so it can be tested on its own. */
import { SETTINGS_IDS, type SettingsTab } from './settings-tabs';

/** Older tools that live inside this site. */
export const TOOLS = ['strategy', 'brand-hub', 'product-hub', 'info-hub', 'documents'] as const;
export type ToolId = (typeof TOOLS)[number];

export type Page =
  | { page: 'home' }
  | { page: 'apps' }
  | { page: 'records' }
  | { page: 'account' }
  | { page: 'support' }
  | { page: 'tool'; tool: ToolId };

export type Place =
  | Page
  /** Over whatever was on screen before it. */
  | { page: 'settings'; tab: SettingsTab }
  /** An app on its own address, at a page inside it ('/' is its start). */
  | { page: 'window'; id: string; path: string };

/** Apps from before this design that open in a window. Addey and SigKitt have addresses of their own. */
const OLDER_WINDOWS = ['quotes', 'reviews', 'logo'];

const rest = (parts: string[]) => `/${parts.join('/')}`;

/** Addresses from before this design, in bookmarks and old emails. */
export function movedTo(path: string): string | null {
  const [first, second, ...more] = path.split('/').filter(Boolean);
  if (first === 'team') return '/settings/team';
  if (first === 'settings') {
    if (!second) return '/settings/team';
    if (['profile', 'security', 'notifications'].includes(second)) return '/account';
  }
  if (first === 'app') {
    const tail = more.length ? rest(more) : '';
    if (second === 'url-qr') return `/addey${tail}`;
    if (second === 'signatures') return `/sigkitt${tail}`;
    if (second === 'people') return '/settings/team';
  }
  return null;
}

/** Null when there is nothing at that address. */
export function placeAt(path: string): Place | null {
  const [first, second, ...more] = path.split('/').filter(Boolean);
  switch (first) {
    case undefined:
      return { page: 'home' };
    case 'apps':
    case 'records':
    case 'account':
      return second ? null : { page: first };
    case 'support':
      // Its own screen reads the ticket from the address.
      return { page: 'support' };
    case 'settings': {
      const tab = SETTINGS_IDS.find((t) => t === second);
      return tab && !more.length ? { page: 'settings', tab } : null;
    }
    case 'addey':
    case 'sigkitt':
      return { page: 'window', id: first, path: rest(second ? [second, ...more] : []) };
    case 'app': {
      if (second && OLDER_WINDOWS.includes(second)) return { page: 'window', id: second, path: rest(more) };
      const tool = TOOLS.find((t) => t === second);
      return tool ? { page: 'tool', tool } : null;
    }
    default:
      return null;
  }
}

/** The address of an app's window. */
export const windowPath = (id: string) => (id === 'addey' || id === 'sigkitt' ? `/${id}` : `/app/${id}`);
