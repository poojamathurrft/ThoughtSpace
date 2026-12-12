import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { Env } from './config/env';
import { AllExceptionsFilter } from './common/exception.filter';

export function configureApp(app: INestApplication) {
  const cfg = app.get(ConfigService<Env, true>);
  const origins = cfg.get('CORS_ORIGINS', { infer: true }).split(',').map((s: string) => s.trim());
  (app.getHttpAdapter().getInstance() as any).set('trust proxy', 1); // Railway sits behind a proxy
  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({ origin: origins, credentials: true, allowedHeaders: ['Content-Type', 'X-RFT-CSRF', 'Authorization'] });
  app.useGlobalFilters(new AllExceptionsFilter());
  app.setGlobalPrefix('api', { exclude: [] });
}
