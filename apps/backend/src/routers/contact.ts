import { TRPCError } from '@trpc/server';
import {
  ContactAvailabilitySchema,
  ContactSubmitInputSchema,
  ContactSubmitOutputSchema,
} from '@arsnova/shared-types';
import { getContactSender } from '../lib/contactMail';
import { logger } from '../lib/logger';
import { checkFixedWindowBudgets, RATE_LIMIT_ENV } from '../lib/rateLimit';
import { getRedis } from '../redis';
import { publicProcedure, router } from '../trpc';

const submissionTtlSeconds = 600;
const success = { ok: true } as const;

export const contactRouter = router({
  getAvailability: publicProcedure.output(ContactAvailabilitySchema).query(() => ({
    enabled: Boolean(getContactSender()),
  })),
  submit: publicProcedure
    .input(ContactSubmitInputSchema)
    .output(ContactSubmitOutputSchema)
    .mutation(async ({ ctx, input }) => {
      if (ctx.req?.method !== 'POST') throw new TRPCError({ code: 'METHOD_NOT_SUPPORTED' });

      const send = getContactSender();
      if (!send) throw new TRPCError({ code: 'PRECONDITION_FAILED' });

      const key = `contact:submission:${input.requestId.toLowerCase()}`;
      try {
        const redis = getRedis();
        const previous = await redis.get(key);
        if (previous === 'sent') return success;
        if (previous === 'uncertain') throw new TRPCError({ code: 'BAD_GATEWAY' });
        if (previous !== null) throw new TRPCError({ code: 'CONFLICT' });

        // The global cap applies to contact only and does not penalize shared IPs.
        const budget = await checkFixedWindowBudgets(
          [{ key: 'contact:global', limit: RATE_LIMIT_ENV.contactGlobalPerMinute }],
          60,
        );
        if (!budget.allowed) {
          throw new TRPCError({
            code: 'TOO_MANY_REQUESTS',
            cause: { retryAfterSeconds: budget.retryAfterSeconds },
          });
        }

        const reserved = await redis.set(key, 'pending', 'EX', submissionTtlSeconds, 'NX');
        if (reserved !== 'OK') throw new TRPCError({ code: 'CONFLICT' });

        try {
          await send(input.email, input.message);
        } catch (error) {
          const responseCode = (error as { responseCode?: unknown } | null)?.responseCode;
          if (typeof responseCode === 'number' && responseCode >= 400 && responseCode < 600) {
            await redis.del(key).catch(() => undefined);
            throw new TRPCError({ code: 'SERVICE_UNAVAILABLE' });
          }
          // A lost SMTP acknowledgement may still mean delivery. Keep the reservation.
          await redis.set(key, 'uncertain', 'KEEPTTL', 'XX').catch(() => undefined);
          throw new TRPCError({ code: 'BAD_GATEWAY' });
        }

        await redis.set(key, 'sent', 'KEEPTTL', 'XX').catch(() => {
          logger.warn('Kontakt: SMTP-Annahme konnte in Redis nicht vermerkt werden.');
        });
        return success;
      } catch (error) {
        if (error instanceof TRPCError) throw error;
        logger.warn('Kontakt: Redis-Prüfung fehlgeschlagen.');
        throw new TRPCError({ code: 'SERVICE_UNAVAILABLE' });
      }
    }),
});
