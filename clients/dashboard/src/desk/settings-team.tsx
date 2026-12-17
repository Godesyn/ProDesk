import { useState } from 'react';
import { Plus } from '@shared/components/icons';
import { InviteModal, TeamList } from '@shared/components/prodesk/team';
import { Btn, TabHeading } from '@shared/components/prodesk/ui';
import type { Brand } from '../suite/data';

export function TeamTab({ brand, openInvite }: { brand: Brand; openInvite: boolean }) {
  const [inviting, setInviting] = useState(openInvite);
  return (
    <>
      <TabHeading
        title="Team & roles"
        sub={`Everyone who can work on ${brand.name}.`}
        action={
          <Btn onClick={() => setInviting(true)}>
            <Plus className="h-3.5 w-3.5" /> Invite
          </Btn>
        }
      />
      <TeamList brand={brand} onInvite={() => setInviting(true)} />
      <p className="mt-4 text-[12px] leading-[18px] text-[#6c7272]">
        Roles are set per app, so a designer can edit links in Addey without seeing billing. Billing and adding apps are for
        the owner and admins only.
      </p>
      {inviting && <InviteModal brand={brand} onClose={() => setInviting(false)} />}
    </>
  );
}
