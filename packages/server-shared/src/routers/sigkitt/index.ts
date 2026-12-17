/** SigKitt: email signatures for a whole team. The earlier app's procedures live in ../signatures.ts. */
import { router } from '../../trpc/trpc.js';
import { brandProcedures } from './brand.js';
import { campaignsRouter } from './campaigns.js';
import { departmentsRouter } from './departments.js';
import { installRouter, versionsRouter } from './mine.js';
import { peopleRouter } from './people.js';
import { personRouter } from './person.js';
import { strategistRouter } from './strategist.js';

export const sigkittRouter = router({
  ...brandProcedures,
  versions: versionsRouter,
  install: installRouter,
  departments: departmentsRouter,
  people: peopleRouter,
  campaigns: campaignsRouter,
  strategist: strategistRouter,
  person: personRouter,
});
