import { Global, Injectable, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Env } from '../config/env';

/** Resend over plain HTTPS (no SDK dependency). Without RESEND_API_KEY it logs and reports "skipped". */
@Injectable()
export class MailService {
  private log = new Logger('Mail');
  constructor(private cfg: ConfigService<Env, true>) {}

  async send(to: string, subject: string, html: string): Promise<'sent' | 'skipped' | 'failed'> {
    const key = this.cfg.get('RESEND_API_KEY', { infer: true });
    if (!key) { this.log.warn(`RESEND_API_KEY unset; email to ${to} skipped`); return 'skipped'; }
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: this.cfg.get('MAIL_FROM', { infer: true }), to, subject, html }),
      });
      if (!res.ok) { this.log.error(`Resend ${res.status}`); return 'failed'; }
      return 'sent';
    } catch (e) { this.log.error((e as Error).message); return 'failed'; }
  }
}

@Global()
@Module({ providers: [MailService], exports: [MailService] })
export class MailModule {}
