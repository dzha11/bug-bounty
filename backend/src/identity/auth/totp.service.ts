import { randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { generateSecret, generateURI, verify } from 'otplib';
import QRCode from 'qrcode';
import { AesGcm } from '../../common/crypto/aes-gcm.js';
import { sha256 } from '../../common/crypto/tokens.js';
import { ENV, type Env } from '../../config/env.js';

const ISSUER = 'CyberHunt KZ';
/** Accept the previous and next 30-second step too, for clock drift between phone and server. */
const EPOCH_TOLERANCE_SECONDS = 30;
export const RECOVERY_CODE_COUNT = 10;

/** TOTP (RFC 6238) second factor and recovery codes (FR-02). */
@Injectable()
export class TotpService {
  private readonly cipher: AesGcm;

  constructor(@Inject(ENV) config: Env) {
    this.cipher = new AesGcm(config.DATA_ENCRYPTION_KEY);
  }

  /** A new 160-bit secret, encrypted for storage, plus what the authenticator app needs. */
  async createSetup(userId: string, email: string) {
    const secret = generateSecret();
    const otpauthUri = generateURI({ issuer: ISSUER, label: email, secret });
    return {
      secret,
      otpauthUri,
      qrCodeDataUrl: await QRCode.toDataURL(otpauthUri),
      encryptedSecret: this.cipher.encrypt(secret, this.aad(userId)),
    };
  }

  /**
   * Checks a 6-digit code. Returns the code's time step when it is valid and newer than
   * `lastTimeStep`, so the caller can store it and reject the same code next time.
   */
  async verify(
    userId: string,
    encryptedSecret: string,
    code: string,
    lastTimeStep: number | null,
  ): Promise<number | null> {
    if (!/^\d{6}$/.test(code)) return null;
    const secret = this.cipher.decrypt(encryptedSecret, this.aad(userId));
    const result = await verify({
      secret,
      token: code,
      epochTolerance: EPOCH_TOLERANCE_SECONDS,
      ...(lastTimeStep !== null ? { afterTimeStep: lastTimeStep } : {}),
    });
    return result.valid && 'timeStep' in result ? result.timeStep : null;
  }

  /** Recovery codes: 80 random bits each, shown once as XXXX-XXXX-XXXX-XXXX, stored as SHA-256. */
  generateRecoveryCodes(): { codes: string[]; hashes: string[] } {
    const codes = Array.from({ length: RECOVERY_CODE_COUNT }, () =>
      formatRecoveryCode(randomBytes(10)),
    );
    return { codes, hashes: codes.map(hashRecoveryCode) };
  }

  private aad(userId: string): string {
    return `users.totp_secret:${userId}`;
  }
}

const BASE32 = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I, easier to type

function formatRecoveryCode(bytes: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  return out.match(/.{4}/g)!.join('-');
}

/** Normalises user input (case, spaces, dashes) before hashing. */
export function hashRecoveryCode(code: string): string {
  return sha256(code.toUpperCase().replace(/[^A-Z0-9]/g, ''));
}
