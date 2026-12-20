import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import {
  checkPasswordShape,
  PASSWORD_PROBLEM_MESSAGES,
} from '../domain/password-policy.js';
import {
  BREACHED_PASSWORD_CHECKER,
  type BreachedPasswordChecker,
} from './breached-passwords.js';

@Injectable()
export class PasswordPolicyService {
  constructor(
    @Inject(BREACHED_PASSWORD_CHECKER)
    private readonly breached: BreachedPasswordChecker,
  ) {}

  /** Throws 400 with a clear message if the password is not acceptable (FR-01 AC4). */
  async assertAcceptable(password: string, email: string): Promise<void> {
    const problem =
      checkPasswordShape(password, email) ??
      ((await this.breached.isBreached(password)) ? 'breached' : null);
    if (problem) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'Bad Request',
        message: 'Validation failed',
        issues: [
          { path: 'password', message: PASSWORD_PROBLEM_MESSAGES[problem] },
        ],
      });
    }
  }
}
