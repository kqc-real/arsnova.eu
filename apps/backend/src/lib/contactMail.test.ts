import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const { transport, sendMail } = vi.hoisted(() => {
  const sendMail = vi.fn().mockResolvedValue({ accepted: ['mail@arsnova.eu'] });
  return { sendMail, transport: vi.fn(() => ({ sendMail })) };
});
vi.mock('nodemailer', () => ({ default: { createTransport: transport } }));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv('CONTACT_SMTP_PASSWORD', 'test-only');
});

afterEach(() => vi.unstubAllEnvs());

it('sends plain text to the configured project mailbox over mandatory STARTTLS', async () => {
  vi.stubEnv('CONTACT_SMTP_HOST', 'smtp.example.org');
  vi.stubEnv('PUBLIC_FRONTEND_URL', 'https://arsnova.eu');
  const { getContactSender } = await import('./contactMail');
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
    subject: '[arsnova.eu] Kontaktanfrage',
    headers: { 'X-ARSnova-Source-Domain': 'arsnova.eu' },
    text: '<b>Text</b>',
  });
});

it('labels arsnova.click mail with the first configured hostname and uses the same mailbox', async () => {
  vi.stubEnv('PUBLIC_FRONTEND_URL', ' https://arsnova.click:443/de/ , https://www.arsnova.click ');
  vi.stubEnv('CONTACT_SMTP_HOST', undefined);
  const { getContactSender } = await import('./contactMail');
  await getContactSender()?.('person@example.org', 'Text');

  expect(transport).toHaveBeenCalledWith(
    expect.objectContaining({
      host: 'mail.your-server.de',
      auth: { user: 'mail@arsnova.eu', pass: 'test-only' },
    }),
  );
  expect(sendMail).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      from: { name: 'ARSnova Kontaktformular', address: 'mail@arsnova.eu' },
      to: 'mail@arsnova.eu',
      subject: '[arsnova.click] Kontaktanfrage',
      headers: { 'X-ARSnova-Source-Domain': 'arsnova.click' },
    }),
  );
});

it.each([undefined, 'arsnova.click', 'ftp://arsnova.click'])(
  'uses a neutral subject when the public URL is missing or invalid (%s)',
  async (publicUrl) => {
    vi.stubEnv('PUBLIC_FRONTEND_URL', publicUrl);
    const { getContactSender } = await import('./contactMail');
    await getContactSender()?.('person@example.org', 'Text');

    expect(sendMail).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ subject: 'Kontaktanfrage', headers: undefined }),
    );
  },
);

it('leaves contact mail disabled without the SMTP password', async () => {
  vi.stubEnv('CONTACT_SMTP_PASSWORD', undefined);
  vi.stubEnv('PUBLIC_FRONTEND_URL', 'https://arsnova.click');
  const { getContactSender } = await import('./contactMail');

  expect(getContactSender()).toBeUndefined();
  expect(transport).not.toHaveBeenCalled();
});
