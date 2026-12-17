import { useActiveContext } from '@shared/hooks/use-active-context';

/**
 * Either of these opens Addey for a teammate: `links` changes codes, `linksViewer`
 * only looks. Owners need neither.
 */
export const LINKS_BRAND_PERMISSIONS = ['links', 'linksViewer'];

/**
 * The brand on screen, out of those this person may open in Addey. If their access
 * to it is taken away it falls back to another, or to none. useEnsureBrandContext
 * in App.tsx tells the server about the change.
 */
export function useLinksContext() {
  return useActiveContext({ appPermissions: LINKS_BRAND_PERMISSIONS });
}
