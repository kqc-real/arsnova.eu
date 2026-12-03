import {
  InstanceCreateGrantSchema,
  InstanceCreatePolicySchema,
  InstanceCreateUnlockInputSchema,
} from '@arsnova/shared-types';
import {
  getInstanceCreateUnlockDurationSeconds,
  instanceCreateRequiresUnlock,
  unlockInstanceCreates,
} from '../lib/instanceCreateAccess';
import { publicProcedure, router } from '../trpc';

export const instanceRouter = router({
  getCreatePolicy: publicProcedure.output(InstanceCreatePolicySchema).query(() =>
    instanceCreateRequiresUnlock()
      ? {
          publicCreatesRequireUnlock: true,
          unlockDurationSeconds: getInstanceCreateUnlockDurationSeconds(),
        }
      : { publicCreatesRequireUnlock: false },
  ),
  unlockCreates: publicProcedure
    .input(InstanceCreateUnlockInputSchema)
    .output(InstanceCreateGrantSchema)
    .mutation(({ input }) => unlockInstanceCreates(input.secret)),
});
