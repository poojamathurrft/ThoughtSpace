import { Global, Injectable, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Env } from '../config/env';

/** Email over plain HTTPS (no SDK). Brevo if BREVO_API_KEY is set, else Resend if RESEND_API_KEY is set; otherwise logs and reports "skipped". */
@Injectable()
export class MailService {
  private log = new Logger('Mail');
  constructor(private cfg: ConfigService<Env, true>) {}

  /** Parses `Name <addr@x>` or a bare address. */
  private sender() {
    const raw = this.cfg.get('MAIL_FROM', { infer: true });
    const m = /^(.*)<([^>]+)>\s*$/.exec(raw);
    return m ? { name: m[1].trim().replace(/^"|"$/g, ''), email: m[2].trim() } : { name: '', email: raw.trim() };
  }

  async send(to: string, subject: string, html: string): Promise<'sent' | 'skipped' | 'failed'> {
    const brevo = this.cfg.get('BREVO_API_KEY', { infer: true });
    const resend = this.cfg.get('RESEND_API_KEY', { infer: true });
    if (!brevo && !resend) { this.log.warn(`No mail provider key set; email to ${to} skipped`); return 'skipped'; }
    try {
      const res = brevo
        ? await fetch('https://api.brevo.com/v3/smtp/email', {
            method: 'POST',
            headers: { 'api-key': brevo, 'Content-Type': 'application/json', accept: 'application/json' },
            body: JSON.stringify({ sender: this.sender(), to: [{ email: to }], subject, htmlContent: html }),
          })
        : await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: { Authorization: `Bearer ${resend}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ from: this.cfg.get('MAIL_FROM', { infer: true }), to, subject, html }),
          });
      if (!res.ok) { this.log.error(`${brevo ? 'Brevo' : 'Resend'} ${res.status}`); return 'failed'; }
      return 'sent';
    } catch (e) { this.log.error((e as Error).message); return 'failed'; }
  }
}

@Global()
@Module({ providers: [MailService], exports: [MailService] })
export class MailModule {}
