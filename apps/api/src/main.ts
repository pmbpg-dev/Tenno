import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { utilities as nestWinstonUtils, WinstonModule } from 'nest-winston';
import * as winston from 'winston';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { getEnv, isProd } from './config/env';

async function bootstrap(): Promise<void> {
  const env = getEnv(); // fails fast on bad configuration

  const logger = WinstonModule.createLogger({
    level: isProd() ? 'info' : 'debug',
    transports: [
      new winston.transports.Console({
        format: isProd()
          ? winston.format.combine(winston.format.timestamp(), winston.format.json())
          : winston.format.combine(winston.format.timestamp(), nestWinstonUtils.format.nestLike('TENNO')),
      }),
    ],
  });

  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger });
  app.set('trust proxy', 1); // behind Railway / a reverse proxy, so rate limits see real client IPs
  configureApp(app);
  app.enableShutdownHooks();

  if (env.NODE_ENV !== 'production') {
    const doc = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().setTitle('TENNO API').setVersion('1').addBearerAuth().build(),
    );
    SwaggerModule.setup('docs', app, doc);
  }

  await app.listen(env.PORT);
  logger.log(`TENNO API listening on :${env.PORT}`);
}

void bootstrap();
