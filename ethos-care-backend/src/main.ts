import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import type { NestExpressApplication } from '@nestjs/platform-express';

function getCorsOrigins(): string[] | true {
  const origins = process.env.CORS_ORIGINS;
  if (!origins) {
    // Default allowed origins for development and production
    return [
      'http://localhost:3000',
      'http://localhost:3001',
      'https://lifemakers-bns.com',
      'https://www.lifemakers-bns.com',
      'https://ethos-care-system.vercel.app',
    ];
  }
  if (origins === '*') return true;
  return origins.split(',').map((o) => o.trim());
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // Azure App Service sits behind its managed reverse proxy. Trust only that hop,
  // so rate limits see the client IP rather than grouping users under the proxy.
  // Direct/local deployments keep Express's default of not trusting forwarded IPs.
  if (process.env.WEBSITE_INSTANCE_ID) app.set('trust proxy', 1);

  app.enableCors({
    origin: getCorsOrigins(),
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
    exposedHeaders: ['Retry-After'],
  });

  // Enable global validation pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Enable global prefix
  app.setGlobalPrefix('api');

  // Next.js uses 3000 by default, so maybe we should run backend on 3001
  await app.listen(process.env.PORT ?? 3001);
}
void bootstrap();
