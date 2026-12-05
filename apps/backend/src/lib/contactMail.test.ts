import { afterEach, expect, it, vi } from 'vitest';
import { getContactSender } from './contactMail';

const { transport, sendMail } = vi.hoisted(() => {
  const sendMail = vi.fn().mockResolvedValue({ accepted: ['mail@arsnova.eu'] });
  return { sendMail, transport: vi.fn(() => ({ sendMail })) };
});
vi.mock('nodemailer', () => ({ default: { createTransport: transport } }));

afterEach(() => vi.unstubAllEnvs());

it('sends plain text to the configured project mailbox over mandatory STARTTLS', async () => {
  vi.stubEnv('CONTACT_SMTP_PASSWORD', 'test-only');
  vi.stubEnv('CONTACT_SMTP_HOST', 'smtp.example.org');
  const send = getContactSender();
  expect(send).toBeDefined();
  await send?.('person@example.org', '<b>Text</b>');
  expect(transport).toHaveBeenCalledWith(
    expect.objectContaining({
      host: 'smtp.example.org',
      port: 587,
      requireTLS: true,
      disableFileAccess: true,
      disableUrlAccess: true,
    }),
  );
  expect(sendMail).toHaveBeenCalledWith({
    from: { name: 'ARSnova Kontaktformular', address: 'mail@arsnova.eu' },
    to: 'mail@arsnova.eu',
    replyTo: { name: '', address: 'person@example.org' },
    subject: 'Kontaktanfrage über arsnova.eu',
    text: '<b>Text</b>',
  });
});
