import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTRPC } from '../../lib/trpc';
import { INVITE_TOKEN_KEY } from '../use-invite-redemption';

/**
 * The team invite this person came in with, if any: from the link they opened,
 * or the one kept from it (Google sign-in and the code screen lose the address).
 * `seat` is null when the link has expired, been used or been withdrawn.
 */
export function useTeamInvite() {
  const trpc = useTRPC();
  const [token, setToken] = useState(
    () => new URLSearchParams(window.location.search).get('invite') ?? localStorage.getItem(INVITE_TOKEN_KEY),
  );
  const query = useQuery({
    ...trpc.auth.teamInvite.queryOptions({ token: token ?? '' }),
    enabled: !!token,
    retry: false,
    staleTime: Infinity,
  });
  return {
    loading: query.isLoading,
    invite: (token && query.data) || null,
    /** Carry on without it. */
    forget: () => {
      localStorage.removeItem(INVITE_TOKEN_KEY);
      setToken(null);
    },
  };
}
