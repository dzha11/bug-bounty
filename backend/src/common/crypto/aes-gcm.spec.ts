import { randomBytes } from 'node:crypto';
import { AesGcm } from './aes-gcm.js';

describe('AesGcm (NFR-02)', () => {
  const key = randomBytes(32).toString('base64');
  const cipher = new AesGcm(key);

  it('round-trips a value', () => {
    const enc = cipher.encrypt('JBSWY3DPEHPK3PXP', 'row-1');
    expect(enc).not.toContain('JBSWY3DPEHPK3PXP');
    expect(cipher.decrypt(enc, 'row-1')).toBe('JBSWY3DPEHPK3PXP');
  });

  it('uses a new IV every time', () => {
    expect(cipher.encrypt('same', 'a')).not.toBe(cipher.encrypt('same', 'a'));
  });

  it('fails when one byte of the ciphertext changes (NFR-02 AC2)', () => {
    const [v, iv, tag, ct] = cipher.encrypt('secret value', 'row-1').split('.');
    const bytes = Buffer.from(ct, 'base64url');
    bytes[0] ^= 0x01;
    expect(() =>
      cipher.decrypt(
        [v, iv, tag, bytes.toString('base64url')].join('.'),
        'row-1',
      ),
    ).toThrow();
  });

  it('fails when the value is moved to another row (aad)', () => {
    const enc = cipher.encrypt('secret value', 'row-1');
    expect(() => cipher.decrypt(enc, 'row-2')).toThrow();
  });

  it('fails with another key', () => {
    const enc = cipher.encrypt('secret value', 'row-1');
    expect(() =>
      new AesGcm(randomBytes(32).toString('base64')).decrypt(enc, 'row-1'),
    ).toThrow();
  });

  it('rejects keys that are not 32 bytes', () => {
    expect(() => new AesGcm(randomBytes(16).toString('base64'))).toThrow();
  });
});
