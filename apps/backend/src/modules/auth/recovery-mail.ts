import nodemailer from 'nodemailer';
import { normalizeEmail, recoverySeconds } from './recovery.js';
import type { RecoveryDelivery } from './recovery.js';

export function loadRecoveryMail(production: boolean, databaseSecret: string, env = process.env): RecoveryDelivery | undefined {
  const host = env.SMTP_HOST;
  if (!host) return undefined;

  const from = normalizeEmail(env.SMTP_FROM);
  const port = Number(env.SMTP_PORT ?? (production ? '587' : '1025'));
  const username = env.SMTP_USERNAME;
  const password = env.SMTP_PASSWORD;
  const secret = env.PASSWORD_RESET_SECRET || (production ? '' : databaseSecret);
  if (!from || !Number.isInteger(port) || port < 1 || port > 65_535 ||
      Boolean(username) !== Boolean(password) || (production && (!username || secret.length < 32 || host === 'mailpit'))) {
    throw new Error('Invalid SMTP or password recovery configuration');
  }
  const transport = nodemailer.createTransport({
    host, port, secure: port === 465, requireTLS: production && port !== 465,
    ...(username && password ? { auth: { user: username, pass: password } } : {}),
    connectionTimeout: 5_000, greetingTimeout: 5_000, socketTimeout: 8_000,
    disableFileAccess: true, disableUrlAccess: true,
  });
  return {
    secret,
    async send(email, code) {
      await transport.sendMail({
        from, to: email,
        subject: 'Chatbot Core password reset',
        text: 'Chatbot Core reset code: ' + code + '\nThis code expires after ' + recoverySeconds +
          ' seconds.\n\nرمز إعادة تعيين كلمة المرور: ' + code + '\nتنتهي صلاحيته بعد دقيقة.',
      });
    },
  };
}
