import { z } from 'zod';

export const CONTACT_EMAIL_MAX_LENGTH = 254;
export const CONTACT_MESSAGE_MAX_LENGTH = 5_000;
// JSON can encode one UTF-16 code unit as six ASCII bytes.
export const CONTACT_MAX_BODY_BYTES = 36 * 1024;

export const ContactEmailSchema = z
  .string()
  .max(CONTACT_EMAIL_MAX_LENGTH)
  .refine((value) => !/\p{Cc}/u.test(value))
  .trim()
  .pipe(z.email());

export const ContactMessageSchema = z.string().max(CONTACT_MESSAGE_MAX_LENGTH).trim().min(1);

export const ContactSubmitInputSchema = z.strictObject({
  email: ContactEmailSchema,
  message: ContactMessageSchema,
  requestId: z.uuid(),
});

export const ContactSubmitOutputSchema = z.object({ ok: z.literal(true) });
export const ContactAvailabilitySchema = z.strictObject({ enabled: z.boolean() });
