import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import { env } from './config/env.js';

async function bootstrap() {
  const config = env(); // fails fast on a missing or invalid setting
  const app = await NestFactory.create(AppModule);
  configureApp(app);
  // The frontend uses port 3000, so the API runs on 3001 by default.
  await app.listen(config.PORT);
}
await bootstrap();
