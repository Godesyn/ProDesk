import { useQueryClient } from '@tanstack/react-query';
import { useTRPC } from '@shared/lib/trpc';

/**
 * What to look up again after a change. Always pathFilter(), never queryKey():
 * the second misses queries that were asked with other arguments.
 */
export function useSigkittInvalidate() {
  const qc = useQueryClient();
  const { sigkitt, shortLinks, featureSubscriptions, signatures, brands, staff } = useTRPC();
  const drop = (...parts: { pathFilter: () => { queryKey: readonly unknown[] } }[]) =>
    Promise.all(parts.map((p) => qc.invalidateQueries(p.pathFilter())));

  return {
    /** One of your own signatures was saved, named, installed or deleted. */
    afterVersionChange: () => drop(sigkitt.versions.list, sigkitt.overview, sigkitt.looks, sigkitt.people.list),
    /** People, departments and their designs hang together: each shows numbers of the others. */
    afterTeamChange: () => drop(sigkitt.overview, sigkitt.looks, sigkitt.people.list, sigkitt.people.check, sigkitt.seats, sigkitt.campaigns.list),
    afterCampaignChange: () => drop(sigkitt.campaigns.list, sigkitt.overview, sigkitt.looks),
    afterSettingsChange: () => drop(sigkitt.overview, sigkitt.looks),
    afterBillingChange: () =>
      drop(
        sigkitt.overview,
        sigkitt.looks,
        sigkitt.people.list,
        sigkitt.people.check,
        sigkitt.seats,
        signatures.invoices,
        shortLinks.paymentMethod,
        featureSubscriptions.myForBrand,
      ),
    afterBrandChange: () => drop(brands.mine, sigkitt.looks, sigkitt.overview, staff.list),
  };
}
