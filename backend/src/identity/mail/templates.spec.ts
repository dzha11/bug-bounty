import { describe, expect, it } from 'vitest';
import { escapeHtml, inviteEmail, verificationEmail } from './templates.js';

const link = 'http://localhost:3000/verify-email?token=abc_DEF-123';

describe('mail templates', () => {
  it('puts the link in the text part and as the button in the HTML part', () => {
    const mail = verificationEmail({
      to: 'aru@cyberhunt.test',
      fullName: 'Aru',
      link,
    });
    expect(mail.subject).toBe('Confirm your CyberHunt KZ account');
    expect(mail.text).toContain(link);
    expect(mail.html).toContain(`href="${link}"`);
    expect(mail.html).toContain('Confirm e-mail');
    expect(mail.html).toContain('24 hours');
  });

  it('escapes the user name, so it cannot inject HTML', () => {
    const mail = inviteEmail({
      to: 'staff@cyberhunt.test',
      fullName: '<img src=x onerror=alert(1)>',
      link: 'http://localhost:3000/accept-invite?token=t',
    });
    expect(mail.html).not.toContain('<img');
    expect(mail.html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(mail.html).toContain('Set password');
    expect(mail.html).toContain('72 hours');
  });

  it('escapes all HTML special characters', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;',
    );
  });
});
