/** One of your own signatures: making it, and (at …/install) putting it in your email. */
import { useMemo, type ReactNode } from 'react';
import { Redirect } from 'wouter';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTRPC } from '@shared/lib/trpc';
import { SmallLoading } from '@shared/components/prodesk/states';
import { SmallError } from '../parts/states';
import type { StudioTarget } from '../parts/studio';
import { useSigkitt, type Version } from '../sigkitt';
import { useSigkittInvalidate } from '../use-invalidate';
import { InstallPage } from './install';
import { SignatureHead, Studio } from './studio';

/** Loads your versions and hands over the one asked for. */
export function WithVersion({ id, children }: { id: string; children: (version: Version) => ReactNode }) {
  const trpc = useTRPC();
  const { brand } = useSigkitt();
  const versions = useQuery(trpc.sigkitt.versions.list.queryOptions({ brandId: brand.id }));
  if (!versions.data) return versions.isError ? <SmallError what="your signature" onRetry={() => void versions.refetch()} /> : <SmallLoading />;
  const version = versions.data.find((v) => v.id === id);
  return version ? <>{children(version)}</> : <Redirect to="/" replace />;
}

function Making({ version, section }: { version: Version; section?: string }) {
  const trpc = useTRPC();
  const { brand, mine, looks } = useSigkitt();
  const { afterVersionChange } = useSigkittInvalidate();
  const save = useMutation(trpc.sigkitt.versions.save.mutationOptions());
  const path = `/signatures/${version.id}`;
  // It's the one they sign in with, whatever an older version says.
  const { email: _old, ...saved } = version.content;
  const target = useMemo<StudioTarget>(
    () => ({
      kind: 'signature',
      id: version.id,
      name: version.name,
      path,
      department: mine,
      base: { ...mine.design, email: looks.user.email },
      saved,
      save: async (own) => {
        await save.mutateAsync({ brandId: brand.id, id: version.id, content: own });
        await afterVersionChange();
      },
    }),
    // `save` and `afterVersionChange` do the same thing every time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [version, mine, looks.user.email, brand.id],
  );
  return (
    <Studio
      target={target}
      section={section}
      head={<SignatureHead name={version.name} content={{ ...target.base, ...saved }} />}
      back={{ href: '/', label: 'All signatures' }}
      next={{ label: 'Install signature', go: (navigate) => navigate(`${path}/install`) }}
    />
  );
}

export const SignaturePage = ({ id, section }: { id: string; section?: string }) => (
  <WithVersion id={id}>{(version) => (section === 'install' ? <InstallPage version={version} /> : <Making version={version} section={section} />)}</WithVersion>
);
