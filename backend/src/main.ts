import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api');
  app.enableCors({
    origin: process.env.CORS_ORIGIN ?? 'http://localhost:3000',
  });
  // The frontend uses port 3000, so the API runs on 3001 by default.
  await app.listen(process.env.PORT ?? 3001);
}
await bootstrap();
