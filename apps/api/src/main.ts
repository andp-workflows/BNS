import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { ConfigService } from '@nestjs/config';

import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';

import helmet from 'helmet';
import compression from 'compression';
import { ValidationPipe } from '@nestjs/common';

import { HttpExceptionFilter } from './common/filters/http-exception.filter';

import { ResponseInterceptor } from './common/interceptors/response.interceptor';

import { LoggingInterceptor } from './common/interceptors/logging.interceptor';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // TASK-13 WP-E (P06): behind a reverse proxy, TRUST_PROXY (for example
  // loopback, 1, or a subnet list) makes req.ip the real client, so the login
  // limits are per client. Unset = unchanged (the socket address).
  const trustProxy = process.env.TRUST_PROXY?.trim();
  if (trustProxy) {
    app.set(
      'trust proxy',
      trustProxy === 'true'
        ? true
        : trustProxy === 'false'
          ? false
          : /^\d+$/.test(trustProxy)
            ? Number(trustProxy)
            : trustProxy.split(',').map((s) => s.trim()),
    );
  }

  app.useGlobalFilters(new HttpExceptionFilter());

  app.useGlobalInterceptors(
    new LoggingInterceptor(),
    new ResponseInterceptor(),
  );

  // Security
  app.use(helmet());

  // Compress responses
  app.use(compression());

  // Enable CORS
  // TASK-12 P1: CORS_ORIGINS is a comma list (required in production; env.validation).
  const origins = (process.env.CORS_ORIGINS ?? 'http://localhost:5000')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  app.enableCors({
    origin: origins,
    credentials: true,
    exposedHeaders: ['X-Total-Count'], // GET /orders paging (TASK-07 O4)
  });

  // Global Validation
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  const configService = app.get(ConfigService);

  // TASK-12 P2: Swagger only outside production, unless SWAGGER_ENABLED=true.
  const swagger =
    process.env.NODE_ENV !== 'production' ||
    process.env.SWAGGER_ENABLED === 'true';
  if (swagger) {
    const config = new DocumentBuilder()
      .setTitle(configService.get<string>('swagger.title')!)
      .setDescription(configService.get<string>('swagger.description')!)
      .setVersion(configService.get<string>('swagger.version')!)
      .addBearerAuth()
      .build();
    SwaggerModule.setup(
      'api/docs',
      app,
      SwaggerModule.createDocument(app, config),
    );
  }

  const port = configService.get<number>('app.port') ?? 4000;

  await app.listen(port);

  console.log(`🚀 Server running on http://localhost:${port}`);
  console.log(
    swagger
      ? `📚 Swagger Docs: http://localhost:${port}/api/docs`
      : '📚 Swagger Docs: disabled',
  );
}

bootstrap().catch((error) => {
  console.error('❌ Failed to start application:', error);
  process.exit(1);
});
