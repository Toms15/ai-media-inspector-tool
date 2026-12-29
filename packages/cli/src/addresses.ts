import { BlockList, isIP } from 'node:net';
import type { NamedPath } from './files.ts';

/*
 * The addresses a person names, and which hosts are private (ADR 0005). Nothing
 * here uses the network.
 */

/** Whether a word of the command is an address. `example.com` alone is a file name. */
export function isAddress(word: string): boolean {
  return /^https?:\/\//i.test(word);
}

/**
 * A named address, as it will be requested: `path` is the same however it was
 * written, and has no fragment, which a site never gets. Of one that cannot be
 * used, `path` is what can be repeated.
 */
export function lookUpAddress(word: string): NamedPath {
  const url = URL.parse(word);
  if (url === null || hasCredentials(url)) {
    const path = withoutPassword(word);
    return { path, key: path, kind: url === null ? 'bad_address' : 'credentials' };
  }
  url.hash = '';
  return { path: url.href, key: url.href, kind: 'address' };
}

export function hasCredentials({ username, password }: URL): boolean {
  return username !== '' || password !== '';
}

/** An `@` as it is, encoded, or wide as some keyboards write it. */
const AT = '(?:[@\uFF20\uFE6B]|%40)';
/** An address, also with slashes missing, or of another kind such as `ftp://`. */
const LIKE_AN_ADDRESS = /^(\s*(?:https?:|[a-z][a-z\d+.-]+:(?=\/\/))[\\/]*)(.*)$/is;
const BEFORE_AT = new RegExp(`^.*${AT}`, 'is');
/** The same, only after a colon, something like `https//`, or `//` at the start. */
const CREDENTIALS = new RegExp(`^(?:\\s*//|.*(?:[:\uFF1A]|%3a|https?\\W)).*${AT}`, 'is');

/**
 * What can be repeated of a word that may be a mistyped address with a password:
 * nothing before the last `@` or, without one, after the first colon when it is
 * not a valid address. A password can have any character, `/` too, so where it
 * ends is not certain. Of any other word, only what comes before an `@` with a
 * colon, `http` or a starting `//` in front is left out.
 */
export function withoutPassword(word: string): string {
  // The colon of a drive, as in `C:\logo@2x.png`, is not that of a password.
  if (/^[a-z]:[\\/][^:]*$/i.test(word)) return word;
  const [, scheme = '', rest = ''] = LIKE_AN_ADDRESS.exec(word) ?? [];
  if (scheme === '') return word.replace(CREDENTIALS, '…@');
  if (BEFORE_AT.test(rest)) return scheme + rest.replace(BEFORE_AT, '…@');
  return URL.canParse(word) ? word : scheme + rest.replace(/:.*$/s, ':…');
}

/** The host of an address to compare with another: a last dot changes nothing. */
export function hostOf({ hostname }: URL): string {
  return hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');
}

/** Names that nobody can register, so that who writes one means a computer near them, and names without a dot. */
const LOCAL_NAME = /^[^.]*$|\.(?:localhost|local|test|internal|home\.arpa)$/;

/**
 * Whether a host is private or local as it is written: an IP address, or a name
 * that can be nothing else. Any other name can be made to lead to a private
 * address by whoever owns it, so writing it is not writing that address.
 */
export function isLocalHost(host: string): boolean {
  return isIP(host) === 0 ? LOCAL_NAME.test(host) : !isPublicAddress(host);
}

/** The ranges with a special use, by IANA's registries. Those of IPv6 are the ones inside GLOBAL_IPV6. */
const SPECIAL = new BlockList();
for (const [network, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const) {
  SPECIAL.addSubnet(network, prefix, 'ipv4');
}
for (const [network, prefix] of [
  // Teredo is in the first and 6to4 is the third: both can hide a private IPv4.
  ['2001::', 23],
  ['2001:db8::', 32],
  ['2002::', 16],
  ['3fff::', 20],
] as const) {
  SPECIAL.addSubnet(network, prefix, 'ipv6');
}

/** The only IPv6 addresses given out for the internet. */
const GLOBAL_IPV6 = new BlockList();
GLOBAL_IPV6.addSubnet('2000::', 3, 'ipv6');

/** IPv4 written inside IPv6, and as a network without IPv4 reaches it (NAT64), in the form of `URL`. */
const IPV4_IN_IPV6 = /^(?:::ffff:|64:ff9b::)(?:([\da-f]{1,4}):)?([\da-f]{1,4})$/;

/** Whether an IP address is one of the internet: not private, local, reserved or of a group of computers. */
export function isPublicAddress(address: string): boolean {
  if (isIP(address) === 4) return !SPECIAL.check(address, 'ipv4');
  // A single form for each address. One with a zone, as `fe80::1%en0`, has none: it is local.
  const ipv6 = URL.parse(`http://[${address}]/`)?.hostname.slice(1, -1);
  if (ipv6 === undefined) return false;
  const [, high = '0', low] = IPV4_IN_IPV6.exec(ipv6) ?? [];
  if (low !== undefined) {
    const [a, b] = [parseInt(high, 16), parseInt(low, 16)];
    return isPublicAddress([a >> 8, a & 0xff, b >> 8, b & 0xff].join('.'));
  }
  return GLOBAL_IPV6.check(ipv6, 'ipv6') && !SPECIAL.check(ipv6, 'ipv6');
}
