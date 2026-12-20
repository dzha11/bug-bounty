import { NestFactory } from '@nestjs/core';
import { z } from 'zod';
import { AppModule } from '../app.module.js';
import { env } from '../config/env.js';
import { UserTokensService } from '../identity/auth/user-tokens.service.js';
import { UsersRepository } from '../identity/users/users.repository.js';

/**
 * Creates the first administrator, who then invites all other staff through the API.
 * Prints a one-time invite link; the administrator sets the password and 2FA from there.
 *
 *   npm run build && npm run admin:create -- admin@cyberhunt.test "Admin Name"
 *   docker compose exec backend node dist/scripts/create-admin.js admin@cyberhunt.test "Admin Name"
 */
const [email, fullName] = z
  .tuple([
    z.email().transform((v) => v.toLowerCase()),
    z.string().trim().min(2).max(200),
  ])
  .parse(process.argv.slice(2));

const app = await NestFactory.createApplicationContext(AppModule, {
  logger: ['error', 'warn'],
});
try {
  const users = app.get(UsersRepository);
  if (await users.findByEmail(email))
    throw new Error(`A user with e-mail ${email} already exists`);
  const user = await users.create(
    { email, fullName, status: 'pending_verification' },
    ['admin'],
  );
  const token = await app.get(UserTokensService).issue(user.id, 'invite');
  console.log(`Administrator ${email} created.`);
  console.log(
    `Set the password within 72 hours: ${env().APP_URL}/accept-invite?token=${token}`,
  );
  console.log(
    `Or through the API: POST /api/auth/accept-invite {"token":"${token}","password":"..."}`,
  );
} finally {
  await app.close();
}
