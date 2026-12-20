import { randomBytes } from 'node:crypto';
import { generate } from 'otplib';
import type { Env } from '../../config/env.js';
import {
  hashRecoveryCode,
  RECOVERY_CODE_COUNT,
  TotpService,
} from './totp.service.js';

describe('TotpService (FR-02)', () => {
  const service = new TotpService({
    DATA_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
  } as Env);

  it('creates a setup with an otpauth URI, a QR code and an encrypted secret', async () => {
    const setup = await service.createSetup('user-1', 'r@cyberhunt.test');
    expect(setup.otpauthUri).toMatch(/^otpauth:\/\/totp\/.*secret=/);
    expect(setup.otpauthUri).toContain('issuer=CyberHunt');
    expect(setup.qrCodeDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(setup.encryptedSecret).not.toContain(setup.secret);
  });

  it('accepts the current code and returns its time step', async () => {
    const setup = await service.createSetup('user-1', 'r@cyberhunt.test');
    const code = await generate({ secret: setup.secret });
    const step = await service.verify(
      'user-1',
      setup.encryptedSecret,
      code,
      null,
    );
    expect(step).toBe(Math.floor(Date.now() / 1000 / 30));
  });

  it('rejects a reused code (replay protection)', async () => {
    const setup = await service.createSetup('user-1', 'r@cyberhunt.test');
    const code = await generate({ secret: setup.secret });
    const step = await service.verify(
      'user-1',
      setup.encryptedSecret,
      code,
      null,
    );
    expect(
      await service.verify('user-1', setup.encryptedSecret, code, step),
    ).toBeNull();
  });

  it('rejects wrong and malformed codes', async () => {
    const setup = await service.createSetup('user-1', 'r@cyberhunt.test');
    const code = await generate({ secret: setup.secret });
    const wrong = String((Number(code) + 1) % 1_000_000).padStart(6, '0');
    expect(
      await service.verify('user-1', setup.encryptedSecret, wrong, null),
    ).toBeNull();
    expect(
      await service.verify('user-1', setup.encryptedSecret, '12345', null),
    ).toBeNull();
  });

  it('rejects a code from 5 minutes ago', async () => {
    const setup = await service.createSetup('user-1', 'r@cyberhunt.test');
    const old = await generate({
      secret: setup.secret,
      epoch: Math.floor(Date.now() / 1000) - 300,
    });
    expect(
      await service.verify('user-1', setup.encryptedSecret, old, null),
    ).toBeNull();
  });

  it('generates 10 unique recovery codes and stores only hashes (FR-02 AC4)', () => {
    const { codes, hashes } = service.generateRecoveryCodes();
    expect(codes).toHaveLength(RECOVERY_CODE_COUNT);
    expect(new Set(codes).size).toBe(RECOVERY_CODE_COUNT);
    for (const c of codes)
      expect(c).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(hashes[0]).toBe(hashRecoveryCode(codes[0]));
    expect(hashes[0]).toMatch(/^[0-9a-f]{64}$/);
  });

  it('normalises recovery code input before hashing', () => {
    expect(hashRecoveryCode('abcd-efgh-jkmn-pqrs')).toBe(
      hashRecoveryCode('ABCD EFGH JKMN PQRS'),
    );
  });
});
