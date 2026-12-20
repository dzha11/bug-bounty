import { Injectable } from '@nestjs/common';
import argon2 from 'argon2';

/**
 * Argon2id with the OWASP Password Storage Cheat Sheet parameters
 * (m = 19 MiB, t = 2, p = 1). Parameters are stored inside the hash, so they can be
 * raised later and old hashes still verify (and get re-hashed on next login).
 */
const OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

@Injectable()
export class PasswordHasher {
  /** A real hash of a random value: verifying against it costs the same time as a real check. */
  private readonly dummyHash = argon2.hash(
    'dummy-password-for-timing',
    OPTIONS,
  );

  hash(password: string): Promise<string> {
    return argon2.hash(password, OPTIONS);
  }

  async verify(hash: string | null, password: string): Promise<boolean> {
    if (!hash) {
      // Unknown user or no password yet: still spend the same time, so response timing
      // doesn't reveal which e-mail addresses are registered.
      await argon2.verify(await this.dummyHash, password).catch(() => false);
      return false;
    }
    return argon2.verify(hash, password).catch(() => false);
  }

  needsRehash(hash: string): boolean {
    return argon2.needsRehash(hash, OPTIONS);
  }
}
