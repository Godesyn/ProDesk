import { createContext, useContext, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { RouterOutputs } from '@server/trpc/router';
import { departmentContent, type DepartmentLook, type SignatureContent } from '@server/modules/signatures/content';
import { LoadError, SmallLoading } from '@shared/components/prodesk/states';
import { useTRPC } from '@shared/lib/trpc';
import { formatPrice } from '@shared/lib/utils';

type Overview = RouterOutputs['sigkitt']['overview'];
export type Looks = RouterOutputs['sigkitt']['looks'];
export type Version = RouterOutputs['sigkitt']['versions']['list'][number];
export type Person = RouterOutputs['sigkitt']['people']['list'][number];
export type Campaign = RouterOutputs['sigkitt']['campaigns']['list'][number];

/** A department with what its signatures are drawn from worked out. */
export type Department = Omit<Looks['departments'][number], 'look'> & {
  look: DepartmentLook;
  /** What everyone in it starts from. */
  design: SignatureContent;
};

/** The brand whose signatures are on screen, and what this person may do with them. */
export interface Sigkitt {
  brand: { id: string; name: string };
  overview: Overview;
  looks: Looks;
  departments: Department[];
  /** The department this person's own signature belongs to. */
  mine: Department;
  timeZone: string;
  /** Designs, people and campaigns. Everyone else only has their own signature here. */
  manages: boolean;
  /** Adding people costs money, so that takes the owner or an admin. */
  isAdmin: boolean;
  /** One person a month, as text. Null = not set up yet, or not theirs to see. */
  price: string | null;
  /** A beta brand pays nothing. */
  free: boolean;
}

const Ctx = createContext<Sigkitt | null>(null);

export function useSigkitt(): Sigkitt {
  const sigkitt = useContext(Ctx);
  if (!sigkitt) throw new Error('useSigkitt is only for screens inside <SigkittProvider>');
  return sigkitt;
}

/** The company's wording can be switched off for everyone; what people wrote themselves stays. */
export function lookFor(look: DepartmentLook, disclaimerOn: boolean): DepartmentLook {
  if (disclaimerOn) return look;
  const { disclaimer: _own, ...design } = look.design ?? {};
  return { ...look, disclaimer: null, design };
}

export function SigkittProvider({
  brand,
  removed,
  children,
}: {
  brand: Sigkitt['brand'];
  /** Shown instead while SigKitt is off the brand. */
  removed: (overview: Overview) => ReactNode;
  children: ReactNode;
}) {
  const trpc = useTRPC();
  const overview = useQuery({
    ...trpc.sigkitt.overview.queryOptions({ brandId: brand.id }),
    // People install from their own emails: nothing here tells us to look again.
    refetchInterval: 60_000,
  });
  const gone = !!overview.data?.removedAt;
  const looks = useQuery({ ...trpc.sigkitt.looks.queryOptions({ brandId: brand.id }), enabled: !!overview.data && !gone });

  if (overview.data && gone) return <>{removed(overview.data)}</>;
  if (!overview.data || !looks.data) {
    return (
      <div className="mx-auto max-w-[1180px] px-4 pt-9 md:px-8">
        {overview.isError || looks.isError ? (
          <LoadError
            what="SigKitt"
            onRetry={() => {
              void overview.refetch();
              if (overview.data) void looks.refetch();
            }}
          >
            Signatures already in people’s emails keep working.
          </LoadError>
        ) : (
          <SmallLoading />
        )}
      </div>
    );
  }

  const { role, money } = overview.data;
  const departments = looks.data.departments.map((d) => {
    const look = lookFor(d.look, looks.data.disclaimerOn);
    return { ...d, look, design: departmentContent(look) };
  });
  return (
    <Ctx.Provider
      value={{
        brand,
        overview: overview.data,
        looks: looks.data,
        departments,
        mine: departments.find((d) => d.id === looks.data.myDepartmentId) ?? departments[0]!,
        timeZone: overview.data.timeZone,
        manages: role !== 'Own',
        isAdmin: role === 'Admin',
        price: money?.each ? formatPrice(money.each, money.currency) : null,
        free: money?.each === 0,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}
