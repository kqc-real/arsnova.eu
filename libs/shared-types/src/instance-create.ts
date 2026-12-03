import { z } from 'zod';

export const INSTANCE_CREATE_TOKEN_HEADER = 'x-instance-create-token';
export const InstanceCreateTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

export const InstanceCreatePolicySchema = z.strictObject({
  publicCreatesRequireUnlock: z.boolean(),
});

export const InstanceCreateUnlockInputSchema = z.strictObject({
  secret: z.string().trim().min(1).max(256),
});

export const InstanceCreateGrantSchema = z.strictObject({
  token: InstanceCreateTokenSchema,
  expiresAt: z.string().datetime(),
});

export type InstanceCreateGrant = z.infer<typeof InstanceCreateGrantSchema>;
