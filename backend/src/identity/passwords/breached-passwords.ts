import { readFileSync } from 'node:fs';
import { Injectable, Logger } from '@nestjs/common';
import { ENV, type Env } from '../../config/env.js';
import { createHash } from 'node:crypto';

/** FR-01 AC4: reject passwords that appear in breach corpuses. */
export interface BreachedPasswordChecker {
  isBreached(password: string): Promise<boolean>;
}
export const BREACHED_PASSWORD_CHECKER = Symbol('BREACHED_PASSWORD_CHECKER');

/**
 * Offline check against the 10,000 most common passwords of 12+ characters from the
 * SecLists "xato-net 10 million" breach corpus (lower-cased). Works without network access.
 */
@Injectable()
export class LocalBreachedPasswordChecker implements BreachedPasswordChecker {
  private static list: Set<string> | undefined;

  private get list(): Set<string> {
    LocalBreachedPasswordChecker.list ??= new Set(
      readFileSync(new URL('./common-passwords.txt', import.meta.url), 'utf8')
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean),
    );
    return LocalBreachedPasswordChecker.list;
  }

  async isBreached(password: string): Promise<boolean> {
    return this.list.has(password.toLowerCase());
  }
}

/**
 * Have I Been Pwned "range" API with k-anonymity: only the first 5 hex characters of the
 * SHA-1 hash leave the server, never the password or its full hash.
 * Falls back to the local list if the API is unreachable, so registration keeps working.
 */
@Injectable()
export class HibpBreachedPasswordChecker implements BreachedPasswordChecker {
  private readonly logger = new Logger(HibpBreachedPasswordChecker.name);

  constructor(private readonly fallback: LocalBreachedPasswordChecker) {}

  async isBreached(password: string): Promise<boolean> {
    if (await this.fallback.isBreached(password)) return true;
    const hash = createHash('sha1')
      .update(password, 'utf8')
      .digest('hex')
      .toUpperCase();
    const prefix = hash.slice(0, 5);
    const suffix = hash.slice(5);
    try {
      const res = await fetch(
        `https://api.pwnedpasswords.com/range/${prefix}`,
        {
          headers: { 'Add-Padding': 'true', 'User-Agent': 'cyberhunt-backend' },
          signal: AbortSignal.timeout(3000),
        },
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = await res.text();
      return body.split('\n').some((line) => {
        const [s, count] = line.trim().split(':');
        return s === suffix && Number(count) > 0;
      });
    } catch (err) {
      this.logger.warn(
        `HIBP check failed, used the local list only: ${(err as Error).message}`,
      );
      return false;
    }
  }
}

export const breachedPasswordCheckerProvider = {
  provide: BREACHED_PASSWORD_CHECKER,
  inject: [ENV, LocalBreachedPasswordChecker],
  useFactory: (config: Env, local: LocalBreachedPasswordChecker) =>
    config.PASSWORD_BREACH_CHECK === 'hibp'
      ? new HibpBreachedPasswordChecker(local)
      : local,
};
