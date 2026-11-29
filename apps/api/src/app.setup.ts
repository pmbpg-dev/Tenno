import { INestApplication, VersioningType } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { static as serveStatic } from 'express';
import helmet from 'helmet';
import { resolve } from 'path';
import { CSRF_HEADER } from './common/guards/csrf-header.guard';
import { getEnv } from './config/env';

/** Shared by main.ts and the e2e tests, so tests run against the real production configuration. */
export function configureApp(app: INestApplication): void {
  const env = getEnv();
  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({
    origin: env.CORS_ORIGINS.split(',').map((o) => o.trim()),
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization', CSRF_HEADER],
  });
  if (env.STORAGE_DRIVER === 'local') {
    // Development only (env validation forbids this driver in staging/production).
    app.use('/uploads', serveStatic(resolve(env.LOCAL_UPLOAD_DIR), {
      index: false,
      maxAge: '7d',
      setHeaders: (res) => res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin'),
    }));
  }
  app.setGlobalPrefix('api', { exclude: ['health'] });
  app.enableVersioning({ type: VersioningType.URI });
}
