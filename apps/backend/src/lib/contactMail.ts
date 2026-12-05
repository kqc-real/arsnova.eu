import nodemailer from 'nodemailer';

const mailbox = 'mail@arsnova.eu';
let sendContact: ReturnType<typeof createSender> | undefined;

function createSender(password: string) {
  const transport = nodemailer.createTransport({
    host: process.env['CONTACT_SMTP_HOST']?.trim() || 'mail.your-server.de',
    port: 587,
    secure: false,
    requireTLS: true,
    auth: { user: mailbox, pass: password },
    dnsTimeout: 5_000,
    connectionTimeout: 5_000,
    greetingTimeout: 5_000,
    socketTimeout: 8_000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });

  return async (replyTo: string, message: string): Promise<void> => {
    await transport.sendMail({
      from: { name: 'ARSnova Kontaktformular', address: mailbox },
      to: mailbox,
      replyTo: { name: '', address: replyTo },
      subject: 'Kontaktanfrage über arsnova.eu',
      text: message,
    });
  };
}

export function getContactSender(): ReturnType<typeof createSender> | undefined {
  const password = process.env['CONTACT_SMTP_PASSWORD'];
  if (!password) return undefined;
  return (sendContact ??= createSender(password));
}
