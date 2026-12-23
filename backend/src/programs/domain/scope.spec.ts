import * as fc from 'fast-check';
import {
  type AssetType,
  isValidAssetIdentifier,
  matchScope,
  normalizeIdentifier,
  type ScopeAsset,
  validateAssets,
} from './scope.js';

const asset = (
  type: AssetType,
  identifier: string,
  inScope = true,
): ScopeAsset => ({
  type,
  identifier,
  inScope,
  tier: inScope ? 1 : null,
  maxSeverity: null,
});

describe('asset identifiers', () => {
  it.each<[AssetType, string, boolean]>([
    ['web', 'https://portal.egov.test', true],
    ['web', 'https://portal.egov.test/app/', true],
    ['api', 'http://10.0.0.5:8080/v2', true],
    ['web', 'ftp://portal.egov.test', false],
    ['web', 'https://portal.egov.test/?q=1', false],
    ['web', 'https://user:pw@portal.egov.test', false],
    ['web', 'https://*.egov.test', false],
    ['web', 'portal', false],
    ['wildcard', '*.egov.test', true],
    ['wildcard', '*.test', false],
    ['wildcard', 'egov.test', false],
    ['wildcard', '*.*.egov.test', false],
    ['ip_range', '10.20.0.0/16', true],
    ['ip_range', '10.20.0.7', true],
    ['ip_range', '2001:db8::/32', true],
    ['ip_range', '10.20.0.0/33', false],
    ['ip_range', '10.20.0.0/', false],
    ['ip_range', '10.20.0.0/1x', false],
    ['ip_range', 'egov.test', false],
    ['android', 'kz.egov.mobile', true],
    ['ios', 'kz.egov.mobile', true],
    ['android', 'egov', false],
    ['other', 'Smart card reader firmware 2.1', true],
    ['other', '   ', false],
  ])('%s %s → %s', (type, identifier, valid) => {
    expect(isValidAssetIdentifier(type, identifier)).toBe(valid);
  });

  it('normalises case and trailing slashes so duplicates are found', () => {
    expect(normalizeIdentifier('web', 'https://Portal.EGOV.test/App/')).toBe(
      'https://portal.egov.test/App',
    );
    expect(normalizeIdentifier('wildcard', ' *.EGOV.test ')).toBe(
      '*.egov.test',
    );
    expect(
      validateAssets([
        asset('web', 'https://portal.egov.test/'),
        asset('web', 'https://PORTAL.egov.test'),
      ]),
    ).toEqual([{ path: 'assets[1]', code: 'duplicate_asset' }]);
    expect(validateAssets([asset('web', 'not a url')])).toEqual([
      { path: 'assets[0]', code: 'invalid_identifier' },
    ]);
  });
});

describe('scope matcher (FR-07 AC3)', () => {
  const scope: ScopeAsset[] = [
    asset('wildcard', '*.egov.test'),
    asset('web', 'https://admin.egov.test', false),
    asset('web', 'https://portal.egov.test/legacy', false),
    asset('api', 'https://api.gov.test/v2'),
    asset('ip_range', '10.20.0.0/16'),
    asset('ip_range', '10.20.5.0/24', false),
    asset('ip_range', '2001:db8::/32'),
    asset('android', 'kz.egov.mobile'),
  ];
  const inScope = (target: string) => matchScope(target, scope).inScope;

  it('matches subdomains of a wildcard, but not the domain itself', () => {
    expect(inScope('https://portal.egov.test/login')).toBe(true);
    expect(inScope('a.b.egov.test')).toBe(true);
    expect(inScope('https://egov.test')).toBe(false);
    expect(inScope('https://notegov.test')).toBe(false);
  });

  it('lets a more specific out-of-scope asset win over a wildcard', () => {
    expect(matchScope('https://admin.egov.test/users', scope)).toMatchObject({
      inScope: false,
      reason: 'excluded',
      asset: { identifier: 'https://admin.egov.test' },
    });
    expect(inScope('https://portal.egov.test/legacy/page')).toBe(false);
    expect(inScope('https://portal.egov.test/legacyx')).toBe(true);
  });

  it('matches a URL asset by host and path on a "/" boundary', () => {
    expect(inScope('https://api.gov.test/v2/users?id=1')).toBe(true);
    expect(inScope('https://api.gov.test/v2')).toBe(true);
    expect(inScope('https://api.gov.test/v3')).toBe(false);
    expect(inScope('https://api.gov.test/v2x')).toBe(false);
  });

  it('matches IP addresses by the longest prefix, IPv4 and IPv6', () => {
    expect(inScope('10.20.1.1')).toBe(true);
    expect(inScope('http://10.20.200.3:8080/')).toBe(true);
    expect(inScope('10.20.5.9')).toBe(false);
    expect(inScope('10.21.0.1')).toBe(false);
    expect(inScope('2001:db8::1')).toBe(true);
    expect(inScope('http://[2001:db8::1]/')).toBe(true);
    expect(inScope('2001:db9::1')).toBe(false);
  });

  it('matches app ids exactly, ignoring case', () => {
    expect(inScope('KZ.egov.mobile')).toBe(true);
    expect(inScope('kz.egov.mobile.beta')).toBe(false);
  });

  it('puts anything that is not listed out of scope', () => {
    expect(matchScope('https://google.com', scope)).toEqual({
      inScope: false,
      reason: 'not_listed',
    });
    expect(matchScope('', scope)).toEqual({
      inScope: false,
      reason: 'not_listed',
    });
    expect(matchScope('portal.egov.test', [])).toEqual({
      inScope: false,
      reason: 'not_listed',
    });
  });

  it('decides for out of scope when an in and an out asset match equally well', () => {
    const tie = [
      asset('web', 'https://x.egov.test'),
      asset('api', 'https://x.egov.test', false),
    ];
    expect(matchScope('https://x.egov.test/a', tie).inScope).toBe(false);
  });

  it('respects a port in the asset', () => {
    const ported = [asset('web', 'https://x.egov.test:8443')];
    expect(matchScope('https://x.egov.test:8443/a', ported).inScope).toBe(true);
    expect(matchScope('https://x.egov.test/a', ported).inScope).toBe(false);
  });

  const label = fc.stringMatching(/^[a-z][a-z0-9]{0,10}$/);

  it('never puts a host in scope that is outside every in-scope wildcard', () => {
    fc.assert(
      fc.property(label, label, (sub, domain) => {
        fc.pre(domain !== 'egov');
        return !matchScope(`https://${sub}.${domain}.test`, [
          asset('wildcard', '*.egov.test'),
        ]).inScope;
      }),
    );
  });

  it('never puts a host in scope when only out-of-scope assets match it', () => {
    fc.assert(
      fc.property(label, (sub) => {
        const excluded = [
          asset('wildcard', '*.egov.test', false),
          asset('web', `https://${sub}.egov.test`, false),
        ];
        return !matchScope(`https://${sub}.egov.test/x`, excluded).inScope;
      }),
    );
  });
});
