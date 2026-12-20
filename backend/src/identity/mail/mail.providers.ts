import type { Provider } from '@nestjs/common';
import { ENV, type Env } from '../../config/env.js';
import { ConsoleMailer, MAILER, type Mailer } from './mailer.js';
import { SmtpMailer } from './smtp-mailer.js';

/** MAIL_TRANSPORT=console (default) writes e-mails to the log; smtp sends them. */
export const mailerProvider: Provider = {
  provide: MAILER,
  inject: [ENV],
  useFactory: (config: Env): Mailer =>
    config.MAIL_TRANSPORT === 'smtp'
      ? SmtpMailer.fromEnv(config)
      : new ConsoleMailer(),
};
