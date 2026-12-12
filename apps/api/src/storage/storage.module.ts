import { BadRequestException, Body, Controller, Global, Injectable, Module, Post, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { z } from 'zod';
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { CurrentUser } from '../common/decorators';
import { AuthUser } from '../common/auth.types';
import { ZodPipe } from '../common/zod.pipe';
import { Env } from '../config/env';

export const PURPOSES = {
  receipt: { mimes: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'], maxBytes: 10 * 1024 * 1024 },
  knowledge: { mimes: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'text/plain', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'], maxBytes: 25 * 1024 * 1024 },
  avatar: { mimes: ['image/jpeg', 'image/png', 'image/webp'], maxBytes: 2 * 1024 * 1024 },
} as const;
export type Purpose = keyof typeof PURPOSES;

/** Private S3-compatible bucket access (Backblaze B2) via short-lived signed URLs. Credentials never leave the backend. */
@Injectable()
export class StorageService {
  private client?: S3Client; private bucket?: string;
  constructor(cfg: ConfigService<Env, true>) {
    const endpoint = cfg.get('S3_ENDPOINT', { infer: true }); const key = cfg.get('S3_ACCESS_KEY_ID', { infer: true }); const secret = cfg.get('S3_SECRET_ACCESS_KEY', { infer: true }); this.bucket = cfg.get('S3_BUCKET', { infer: true });
    if (endpoint && key && secret && this.bucket) this.client = new S3Client({ region: cfg.get('S3_REGION', { infer: true }), endpoint, credentials: { accessKeyId: key, secretAccessKey: secret }, requestChecksumCalculation: 'WHEN_REQUIRED', responseChecksumValidation: 'WHEN_REQUIRED' });
  }
  get enabled() { return !!this.client; }
  private c() { if (!this.client) throw new ServiceUnavailableException('File storage is not configured'); return this.client; }

  keyFor(purpose: Purpose, userId: string, filename: string) { return `${purpose}/${userId}/${randomUUID()}-${filename.replace(/[^\w.-]+/g, '_').slice(-80)}`; }
  async presignUpload(key: string, mime: string, size: number) { return getSignedUrl(this.c(), new PutObjectCommand({ Bucket: this.bucket, Key: key, ContentType: mime, ContentLength: size }), { expiresIn: 600 }); }
  async presignDownload(key: string) { return getSignedUrl(this.c(), new GetObjectCommand({ Bucket: this.bucket, Key: key }), { expiresIn: 300 }); }
  async exists(key: string) { try { await this.c().send(new HeadObjectCommand({ Bucket: this.bucket, Key: key })); return true; } catch { return false; } }
  async remove(key: string) { await this.c().send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key })); }
}

/** A key is only acceptable if it was minted for this user and purpose. */
export const ownsKey = (key: string, purpose: Purpose, userId: string) => key.startsWith(`${purpose}/${userId}/`);

const schema = z.object({ purpose: z.enum(['receipt', 'knowledge', 'avatar']), filename: z.string().min(1).max(200), mime: z.string(), size: z.number().int().positive() });
@Controller('files')
export class FilesController {
  constructor(private storage: StorageService) {}
  @Post('upload-url') async uploadUrl(@CurrentUser() u: AuthUser, @Body(new ZodPipe(schema)) b: z.infer<typeof schema>) {
    const rule = PURPOSES[b.purpose];
    if (!(rule.mimes as readonly string[]).includes(b.mime)) throw new BadRequestException('File type not allowed');
    if (b.size > rule.maxBytes) throw new BadRequestException(`File too large (max ${rule.maxBytes / 1024 / 1024} MB)`);
    const key = this.storage.keyFor(b.purpose, u.id, b.filename);
    return { key, url: await this.storage.presignUpload(key, b.mime, b.size), method: 'PUT', headers: { 'Content-Type': b.mime } };
  }
}

@Global()
@Module({ controllers: [FilesController], providers: [StorageService], exports: [StorageService] })
export class StorageModule {}
