export function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^(0|[1-9]\d{0,2})$/.test(part) || Number(part) > 255) return null;
    value = value * 256 + Number(part);
  }
  return value;
}

/**
 * Expand an IPv6 literal (optionally with an embedded IPv4 tail such as
 * `::ffff:1.2.3.4`) into its eight 16-bit hextets. Returns null for invalid input.
 */
export function expandIPv6(ip: string): number[] | null {
  if (ip.length > 45 || !ip.includes(':')) return null;
  let s = ip;

  // Fold a trailing dotted-quad IPv4 (::ffff:1.2.3.4) into two hextets.
  const v4 = s.match(/(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/);
  if (v4) {
    const n = ipv4ToInt(v4[1]);
    if (n === null || s[v4.index! - 1] !== ':') return null;
    s = s.slice(0, v4.index) + ((n >>> 16) & 0xffff).toString(16) + ':' + (n & 0xffff).toString(16);
  }

  const halves = s.split('::');
  if (halves.length > 2) return null;

  const parseGroups = (part: string): number[] | null => {
    if (part === '') return [];
    const out: number[] = [];
    for (const g of part.split(':')) {
      if (!/^[0-9a-f]{1,4}$/i.test(g)) return null;
      out.push(parseInt(g, 16));
    }
    return out;
  };

  const head = parseGroups(halves[0]);
  const tail = halves.length === 2 ? parseGroups(halves[1]) : [];
  if (head === null || tail === null) return null;

  if (halves.length === 2) {
    const fill = 8 - head.length - tail.length;
    if (fill < 1) return null;
    return [...head, ...new Array(fill).fill(0), ...tail];
  }
  return head.length === 8 ? head : null;
}

// Non-geographic ranges from IANA's IPv4 and IPv6 Special-Purpose Address
// Registries, with multicast and broadcast. Keep this display logic separate
// from the destination checks used for server-side requests.
const specialV4 = ([
  ['0.0.0.0', 8, 'This network'],
  ['10.0.0.0', 8, 'Private network'],
  ['100.64.0.0', 10, 'Shared address space (CGNAT)'],
  ['127.0.0.0', 8, 'Loopback'],
  ['169.254.0.0', 16, 'Link-local'],
  ['172.16.0.0', 12, 'Private network'],
  ['192.0.0.0', 24, 'IETF protocol assignment'],
  ['192.0.2.0', 24, 'Documentation'],
  ['192.88.99.0', 24, 'Deprecated 6to4 relay'],
  ['192.168.0.0', 16, 'Private network'],
  ['198.18.0.0', 15, 'Benchmarking'],
  ['198.51.100.0', 24, 'Documentation'],
  ['203.0.113.0', 24, 'Documentation'],
  ['224.0.0.0', 4, 'Multicast'],
  ['240.0.0.0', 4, 'Reserved']
] as const).map(([base, bits, label]) => ({ base: ipv4ToInt(base)!, mask: -1 << (32 - bits), label }));

/** A local explanation for addresses where public IP enrichment is inappropriate. */
export function specialIpLabel(ip: string): string | null {
  const address = ipv4ToInt(ip);
  if (address !== null) {
    if (ip === '255.255.255.255') return 'Limited broadcast';
    if (ip === '192.0.0.9' || ip === '192.0.0.10') return null;
    return specialV4.find(({ base, mask }) => ((address ^ base) & mask) === 0)?.label ?? null;
  }
  const h = expandIPv6(ip);
  if (!h) return 'Invalid IP address';
  if (h.slice(0, 5).every(n => n === 0)) {
    if (h[5] === 0xffff) return 'IPv4-mapped IPv6';
    if (h[5] === 0 && h[6] === 0 && h[7] <= 1) return h[7] ? 'Loopback' : 'Unspecified';
  }
  const [first, second, third, fourth] = h;
  if (first === 0x64 && second === 0xff9b && third === 1) return 'Local IPv4 translation';
  if (first === 0x100 && second === 0 && third === 0 && fourth <= 1) return fourth ? 'Dummy prefix' : 'Discard-only';
  if (first === 0x2001 && second === 2 && third === 0) return 'Benchmarking';
  if ((first === 0x2001 && second === 0xdb8) || (first === 0x3fff && second < 0x1000)) return 'Documentation';
  if (first === 0x5f00) return 'Segment routing';
  if ((first & 0xfe00) === 0xfc00) return 'Unique local';
  if ((first & 0xffc0) === 0xfe80) return 'Link-local';
  if ((first & 0xffc0) === 0xfec0) return 'Deprecated site-local';
  if ((first & 0xff00) === 0xff00) return 'Multicast';
  return null;
}
