import { BlockList, isIP } from 'node:net';
import type { Severity } from './severity.js';
import type { Tier } from './reward-matrix.js';

/**
 * Program scope: a list of typed assets, each in or out of scope (the HackerOne model, see
 * docs/research/t16-programs-safe-harbor.md, section 2.1).
 *
 *   web, api   a URL: https://portal.egov.test or https://api.egov.test/v2
 *   wildcard   every subdomain of a domain: *.egov.test (not egov.test itself)
 *   ip_range   one IP address or a CIDR range, IPv4 or IPv6: 10.20.0.0/16
 *   android    package name: kz.egov.mobile
 *   ios        bundle id: kz.egov.mobile
 *   other      any other identifier (a desktop app, a device), compared as text
 *
 * The string values are stored in the database, so never rename them.
 */
export const ASSET_TYPES = [
  'web',
  'api',
  'wildcard',
  'ip_range',
  'android',
  'ios',
  'other',
] as const;
export type AssetType = (typeof ASSET_TYPES)[number];

export function isAssetType(value: unknown): value is AssetType {
  return (
    typeof value === 'string' &&
    (ASSET_TYPES as readonly string[]).includes(value)
  );
}

export interface ScopeAsset {
  type: AssetType;
  identifier: string;
  inScope: boolean;
  /** Reward tier. null = in scope, but no bounty (e.g. a test environment). */
  tier: Tier | null;
  /** Highest severity that can be rewarded for this asset, or null for no cap. */
  maxSeverity: Severity | null;
}

export type ScopeAssetIssueCode = 'invalid_identifier' | 'duplicate_asset';

export interface ScopeAssetIssue {
  path: string;
  code: ScopeAssetIssueCode;
}

const HOST_LABEL = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/;
const APP_ID = /^[a-z][a-z0-9_-]*(\.[a-z0-9_-]+)+$/i;

function isHostname(host: string): boolean {
  const labels = host.split('.');
  return labels.length >= 2 && labels.every((l) => HOST_LABEL.test(l));
}

/** Parses an http(s) URL. Returns null for anything else. */
function parseHttpUrl(text: string): URL | null {
  try {
    const url = new URL(text);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

/** URL host without IPv6 brackets and without a trailing dot. */
function hostOf(url: URL): string {
  return url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');
}

function parseCidr(
  text: string,
): { address: string; prefix: number; family: 'ipv4' | 'ipv6' } | null {
  const [address, prefixText, ...rest] = text.trim().split('/');
  if (rest.length > 0) return null;
  const version = isIP(address);
  if (version === 0) return null;
  const maxPrefix = version === 4 ? 32 : 128;
  if (prefixText !== undefined && !/^\d{1,3}$/.test(prefixText)) return null;
  const prefix = prefixText === undefined ? maxPrefix : Number(prefixText);
  if (prefix > maxPrefix) return null;
  return { address, prefix, family: version === 4 ? 'ipv4' : 'ipv6' };
}

/** Whether an identifier is valid for its asset type. */
export function isValidAssetIdentifier(
  type: AssetType,
  identifier: string,
): boolean {
  const text = identifier.trim();
  if (text === '' || text.length > 500) return false;
  switch (type) {
    case 'web':
    case 'api': {
      const url = parseHttpUrl(text);
      return (
        url !== null &&
        url.username === '' &&
        url.password === '' &&
        url.search === '' &&
        url.hash === '' &&
        (isHostname(hostOf(url)) || isIP(hostOf(url)) !== 0)
      );
    }
    case 'wildcard':
      return text.startsWith('*.') && isHostname(text.slice(2).toLowerCase());
    case 'ip_range':
      return parseCidr(text) !== null;
    case 'android':
    case 'ios':
      return APP_ID.test(text);
    case 'other':
      return true;
  }
}

/** Identifier in a form where equal assets compare equal (lower case, no trailing slash). */
export function normalizeIdentifier(
  type: AssetType,
  identifier: string,
): string {
  const text = identifier.trim();
  switch (type) {
    case 'web':
    case 'api': {
      const url = parseHttpUrl(text);
      if (!url) return text;
      const path = url.pathname.replace(/\/+$/, '');
      return `${url.protocol}//${url.host}${path}`;
    }
    case 'ip_range':
    case 'wildcard':
    case 'android':
    case 'ios':
    case 'other':
      return text.toLowerCase();
  }
}

/** Every identifier valid for its type, and no asset listed twice. */
export function validateAssets(
  assets: readonly ScopeAsset[],
): ScopeAssetIssue[] {
  const issues: ScopeAssetIssue[] = [];
  const seen = new Set<string>();
  assets.forEach((asset, index) => {
    const path = `assets[${index}]`;
    if (!isValidAssetIdentifier(asset.type, asset.identifier)) {
      issues.push({ path, code: 'invalid_identifier' });
      return;
    }
    const k = `${asset.type} ${normalizeIdentifier(asset.type, asset.identifier)}`;
    if (seen.has(k)) issues.push({ path, code: 'duplicate_asset' });
    seen.add(k);
  });
  return issues;
}

/** `text` is always the trimmed, lower-case input, for app ids and other text assets. */
type Target = { text: string } & (
  | {
      kind: 'ip';
      address: string;
      family: 'ipv4' | 'ipv6';
      host: string;
      path: string;
      port: string;
    }
  | { kind: 'host'; host: string; path: string; port: string }
  | { kind: 'text' }
);

/**
 * Reads what a researcher typed as the affected target: a URL, a bare host
 * (portal.egov.test/login), an IP address or an app id.
 */
function parseTarget(raw: string): Target {
  const text = raw.trim();
  const lower = text.toLowerCase();
  const bareIp = isIP(text);
  if (bareIp !== 0) {
    const family = bareIp === 4 ? 'ipv4' : 'ipv6';
    return {
      kind: 'ip',
      text: lower,
      address: text,
      family,
      host: text,
      path: '/',
      port: '',
    };
  }
  const url = parseHttpUrl(text.includes('://') ? text : `https://${text}`);
  if (url) {
    const host = hostOf(url);
    const ip = isIP(host);
    const path = url.pathname || '/';
    if (ip !== 0) {
      const family = ip === 4 ? 'ipv4' : 'ipv6';
      return {
        kind: 'ip',
        text: lower,
        address: host,
        family,
        host,
        path,
        port: url.port,
      };
    }
    if (isHostname(host))
      return { kind: 'host', text: lower, host, path, port: url.port };
  }
  return { kind: 'text', text: lower };
}

/** true if `path` is `prefix` or below it (on a "/" boundary, so /api doesn't match /apix). */
function pathWithin(path: string, prefix: string): boolean {
  const p = prefix.replace(/\/+$/, '');
  return p === '' || path === p || path.startsWith(`${p}/`);
}

/**
 * How well an asset matches a target, or 0 for no match. A higher number is a more specific
 * match. The most specific asset decides, like the longest prefix in a routing table:
 *   app ids and other text      3 000 000
 *   web / api URL               2 000 000 + length of the URL path
 *   wildcard *.a.b              1 000 000 + number of labels
 *   ip_range                    the prefix length (0–128)
 */
function specificity(asset: ScopeAsset, target: Target): number {
  const id = asset.identifier.trim();
  switch (asset.type) {
    case 'android':
    case 'ios':
    case 'other':
      return target.text === id.toLowerCase() ? 3_000_000 : 0;
    case 'web':
    case 'api': {
      if (target.kind === 'text') return 0;
      const url = parseHttpUrl(id);
      if (!url) return 0;
      if (hostOf(url) !== target.host) return 0;
      if (url.port !== '' && url.port !== target.port) return 0;
      if (!pathWithin(target.path, url.pathname)) return 0;
      return 2_000_000 + url.pathname.replace(/\/+$/, '').length;
    }
    case 'wildcard': {
      if (target.kind !== 'host') return 0;
      const domain = id.slice(2).toLowerCase();
      return target.host.endsWith(`.${domain}`)
        ? 1_000_000 + domain.split('.').length
        : 0;
    }
    case 'ip_range': {
      if (target.kind !== 'ip') return 0;
      const cidr = parseCidr(id);
      if (!cidr || cidr.family !== target.family) return 0;
      const list = new BlockList();
      list.addSubnet(cidr.address, cidr.prefix, cidr.family);
      return list.check(target.address, target.family) ? cidr.prefix + 1 : 0;
    }
  }
}

export type ScopeMatch =
  | { inScope: true; asset: ScopeAsset }
  | { inScope: false; reason: 'excluded'; asset: ScopeAsset }
  | { inScope: false; reason: 'not_listed' };

/**
 * Decides whether a target is in scope (used for FR-07 AC3: a report on a target outside the
 * scope is flagged automatically).
 *
 * The most specific matching asset decides. So `*.egov.test` in scope with
 * `https://admin.egov.test` out of scope excludes the admin portal only. When an in-scope and
 * an out-of-scope asset match equally well, out of scope wins. A target that no asset matches
 * is out of scope: only what is listed is authorised.
 */
export function matchScope(
  target: string,
  assets: readonly ScopeAsset[],
): ScopeMatch {
  const parsed = parseTarget(target);
  let best: { asset: ScopeAsset; score: number } | null = null;
  for (const asset of assets) {
    const score = specificity(asset, parsed);
    if (score === 0) continue;
    if (
      !best ||
      score > best.score ||
      (score === best.score && !asset.inScope)
    ) {
      best = { asset, score };
    }
  }
  if (!best) return { inScope: false, reason: 'not_listed' };
  return best.asset.inScope
    ? { inScope: true, asset: best.asset }
    : { inScope: false, reason: 'excluded', asset: best.asset };
}
