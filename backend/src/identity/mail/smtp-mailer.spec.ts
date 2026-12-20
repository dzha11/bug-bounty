import nodemailer from 'nodemailer';
import { describe, expect, it, vi } from 'vitest';
import { SmtpMailer } from './smtp-mailer.js';
import { verificationEmail } from './templates.js';

describe('SmtpMailer', () => {
  it('sends from MAIL_FROM with both the text and the HTML part', async () => {
    // jsonTransport builds the message without a network connection.
    const transport = nodemailer.createTransport({ jsonTransport: true });
    const sendMail = vi.spyOn(transport, 'sendMail');
    const mailer = new SmtpMailer(
      transport,
      'CyberHunt KZ <noreply@cyberhunt.test>',
    );
    const mail = verificationEmail({
      to: 'aru@cyberhunt.test',
      fullName: 'Aru',
      link: 'http://localhost:3000/verify-email?token=abc',
    });

    await mailer.send(mail);

    expect(sendMail).toHaveBeenCalledWith({
      from: 'CyberHunt KZ <noreply@cyberhunt.test>',
      to: 'aru@cyberhunt.test',
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
    });
  });

  it('does not throw when the SMTP server fails', async () => {
    const transport = nodemailer.createTransport({ jsonTransport: true });
    vi.spyOn(transport, 'sendMail').mockRejectedValue(
      new Error('connect ECONNREFUSED'),
    );
    const mailer = new SmtpMailer(transport, 'noreply@cyberhunt.test');
    await expect(
      mailer.send({ to: 'a@b.test', subject: 's', text: 't' }),
    ).resolves.toBeUndefined();
  });
});
