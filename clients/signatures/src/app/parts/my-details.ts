import { BLANK, departmentContent, differences, personContent, type SignatureContent } from '@server/modules/signatures/content';
import type { Sigkitt } from '../sigkitt';

/** What's already known about whoever is signed in, so a new signature starts with it filled in. */
export function myDetails({ mine, looks }: Pick<Sigkitt, 'mine' | 'looks'>): SignatureContent {
  const { me, user } = looks;
  if (!me) return { fullName: user.fullName };
  // Without BLANK an empty field would count as one they had emptied themselves.
  const { email: _account, ...own } = differences(personContent(mine.look, me), { ...BLANK, ...departmentContent(mine.look) }) ?? {};
  return own;
}
