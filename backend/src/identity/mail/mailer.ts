import { Injectable, Logger } from '@nestjs/common';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
}

/** Port for sending e-mail. The MVP uses the console adapter; an SMTP adapter can replace it. */
export interface Mailer {
  send(message: MailMessage): Promise<void>;
}
export const MAILER = Symbol('MAILER');

/** Development adapter: writes the e-mail to the log, so the link can be copied from there. */
@Injectable()
export class ConsoleMailer implements Mailer {
  private readonly logger = new Logger('Mail');

  async send(message: MailMessage): Promise<void> {
    this.logger.log(`To: ${message.to} | ${message.subject}\n${message.text}`);
  }
}

/** Test adapter: keeps sent messages in memory. */
export class InMemoryMailer implements Mailer {
  readonly sent: MailMessage[] = [];

  async send(message: MailMessage): Promise<void> {
    this.sent.push(message);
  }

  lastTo(email: string): MailMessage | undefined {
    return this.sent.filter((m) => m.to === email).at(-1);
  }
}
