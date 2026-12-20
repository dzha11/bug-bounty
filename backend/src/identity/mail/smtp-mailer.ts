import { Logger } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';
import type { Env } from '../../config/env.js';
import type { MailMessage, Mailer } from './mailer.js';

/**
 * Sends e-mail through an SMTP server: Mailpit in development, any provider in production.
 *
 * A failed send is logged and not thrown. The account is already saved at that point, and
 * the user can ask for a new link ("Send the link again"), so a mail outage must not turn
 * a registration into an error. The log line never contains the message body, because the
 * body holds a one-time token.
 */
export class SmtpMailer implements Mailer {
  private readonly logger = new Logger('Mail');

  constructor(
    private readonly transport: Transporter,
    private readonly from: string,
  ) {}

  static fromEnv(config: Env): SmtpMailer {
    const transport = nodemailer.createTransport({
      host: config.SMTP_HOST,
      port: config.SMTP_PORT,
      secure: config.SMTP_SECURE,
      auth:
        config.SMTP_USER && config.SMTP_PASSWORD
          ? { user: config.SMTP_USER, pass: config.SMTP_PASSWORD }
          : undefined,
      // Fail fast instead of holding the HTTP request for minutes.
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });
    return new SmtpMailer(transport, config.MAIL_FROM);
  }

  async send(message: MailMessage): Promise<void> {
    try {
      await this.transport.sendMail({
        from: this.from,
        to: message.to,
        subject: message.subject,
        text: message.text,
        html: message.html,
      });
      this.logger.log(`Sent "${message.subject}" to ${message.to}`);
    } catch (err) {
      this.logger.error(
        `Could not send "${message.subject}" to ${message.to}: ${(err as Error).message}`,
      );
    }
  }
}
