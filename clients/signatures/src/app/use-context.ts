import { useActiveContext } from '@shared/hooks/use-active-context';

/**
 * Either of these opens SigKitt for a teammate: `signatures` runs it for the brand,
 * `ownSignature` (see brands.mine) is everyone who has a signature there and can see
 * only that one. Owners need neither.
 */
export const SIGNATURES_BRAND_PERMISSIONS = ['signatures', 'ownSignature'];

/** The brand on screen, out of those this person may open in SigKitt. */
export function useSignaturesContext() {
  return useActiveContext({ appPermissions: SIGNATURES_BRAND_PERMISSIONS });
}
