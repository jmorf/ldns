import type { DnsData } from './types';
import { toAsciiDomain } from './domain-parser';

const SECTION_ORDER = ['SOA', 'NS', 'A', 'AAAA', 'CNAME', 'MX', 'TXT', 'SRV', 'CAA'];
const LABELS: Record<string, string> = { NS: 'Name Servers' };
const NAME_FIELDS: Record<string, number[]> = {
  NS: [0], PTR: [0], CNAME: [0], MX: [1], SRV: [3], SOA: [0, 1], HTTPS: [1], SVCB: [1]
};

function absolute(name: string) {
  return name.endsWith('.') ? name : name + '.';
}

// An individual DNS character string is limited to 255 octets.
function quoteTxt(data: string): string {
  const chunks: string[] = [];
  let chunk = '';
  let bytes = 0;
  for (const char of data) {
    const code = char.codePointAt(0)!;
    const size = code < 128 ? 1 : code < 2048 ? 2 : code < 65536 ? 3 : 4;
    if (bytes + size > 255) {
      chunks.push(chunk);
      chunk = '';
      bytes = 0;
    }
    if (code < 32 || code === 127) chunk += '\\' + String(code).padStart(3, '0');
    else chunk += char === '"' || char === '\\' ? '\\' + char : char;
    bytes += size;
  }
  chunks.push(chunk);
  return chunks.map(s => '"' + s + '"').join(' ');
}

function formatRecord(type: string, data: string): string | null {
  if (type === 'TXT') return quoteTxt(data);
  if (!data || /[\r\n\0]/.test(data)) return null;
  if (data.startsWith('\\#')) return data;
  // Resolver output may omit the final dot. Relative targets would inherit $ORIGIN.
  const fields = data.trim().split(/\s+/);
  if (!NAME_FIELDS[type]) return data;
  for (const i of NAME_FIELDS[type]) {
    if (!fields[i] || !/^[\w.-]+$/.test(fields[i])) return null;
    fields[i] = absolute(fields[i]);
  }
  if (type === 'SOA' && (fields.length !== 7 || !fields.slice(2).every(f => /^\d+$/.test(f)))) return null;
  return fields.join(' ');
}

/** Public resolver answers are a snapshot. Omit external and ambiguous owners. */
export function generateZoneFile(domain: string, records: DnsData, now: Date = new Date()): string {
  const origin = absolute(toAsciiDomain(domain).toLowerCase());
  if (!/^[\w.-]+\.$/.test(origin)) throw new Error('Invalid DNS name');
  const lines = [
    `; Public DNS snapshot for ${origin}`,
    `; Generated on ${now.toISOString()}`,
    '; Only observed records with local owners are included.',
    '', '$ORIGIN ' + origin, '$TTL 3600', ''
  ];
  const types = [...SECTION_ORDER, ...Object.keys(records).filter(t => !SECTION_ORDER.includes(t)).sort()];
  let skipped = 0;
  for (const type of types) {
    const section: string[] = [];
    for (const record of records[type] ?? []) {
      const owner = record.owner ? absolute(record.owner.toLowerCase()) : origin;
      const unknownOwner = !record.owner && records.CNAME?.length && type !== 'CNAME';
      const data = formatRecord(type, record.data);
      if (unknownOwner || !data || !/^[A-Z0-9]+$/.test(type) || !/^[\w.*-]+$/.test(owner) ||
          (owner !== origin && !owner.endsWith('.' + origin))) {
        skipped++;
        continue;
      }
      const ttl = record.ttl ?? 3600;
      if (!Number.isInteger(ttl) || ttl < 0 || ttl > 2147483647) {
        skipped++;
        continue;
      }
      section.push(`${owner === origin ? '@' : owner} ${ttl} IN ${type} ${data}`);
    }
    if (section.length) lines.push('; ' + (LABELS[type] ?? type + ' Records'), ...section, '');
  }
  if (skipped) lines.push(`; Omitted ${skipped} external or ambiguous record(s).`, '');
  return lines.join('\n');
}
