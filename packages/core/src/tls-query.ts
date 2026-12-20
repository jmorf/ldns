/** Latest matching CT entry by validity start. This is independent of the live endpoint. */
export interface TlsCertificate {
  id: string;
  issuer: string;
  commonName: string;
  san: string[];
  notBefore: string;
  notAfter: string;
  daysUntilExpiry: number;
  daysSinceIssued: number;
  serialNumber?: string;
  source: 'crt.sh';
  ctLogUrl: string;
}

import { CT_MAX_BYTES, fetchJson } from './fetch-utils';

interface CrtShRow {
  issuer_ca_id: number;
  issuer_name: string;
  common_name: string;
  name_value: string;
  id: number;
  entry_timestamp: string;
  not_before: string;
  not_after: string;
  serial_number?: string;
}

// crt.sh returns UTC timestamps, sometimes without a zone suffix.
function parseTime(value: string) {
  return Date.parse(/^\d{4}-\d\d-\d\dT[\d:.]+$/.test(value) ? value + 'Z' : value);
}

export function certificateDays({ notBefore, notAfter }: Pick<TlsCertificate, 'notBefore' | 'notAfter'>) {
  const now = Date.now();
  return {
    daysUntilExpiry: Math.floor((parseTime(notAfter) - now) / 86_400_000),
    daysSinceIssued: Math.floor((now - parseTime(notBefore)) / 86_400_000)
  };
}

export async function fetchTlsCertificate(domain: string, signal?: AbortSignal): Promise<TlsCertificate | null> {
  const url = `https://crt.sh/?q=${encodeURIComponent(domain)}&output=json&exclude=expired&deduplicate=Y`;
  const { response: res, data: rows } = await fetchJson(
    url, { signal, headers: { Accept: 'application/json' } }, 12_000, CT_MAX_BYTES
  );
  if (!res.ok) {
    if (res.status === 503) throw new Error('crt.sh is overloaded; try again');
    throw new Error(`crt.sh returned ${res.status}`);
  }
  if (!Array.isArray(rows)) throw new Error('crt.sh returned invalid certificate data');
  if (!rows.length) return null;

  // Compare each timestamp once. Keep the first row on a tie.
  let top: CrtShRow | undefined;
  let latest = -Infinity;
  for (const row of rows as CrtShRow[]) {
    const time = parseTime(row.not_before);
    if (time > latest && parseTime(row.not_after) > time) {
      top = row;
      latest = time;
    }
  }
  if (!top) throw new Error('crt.sh returned invalid certificate dates');

  const san = (top.name_value || '').split('\n').map((s) => s.trim()).filter(Boolean);
  return {
    id: String(top.id),
    issuer: top.issuer_name,
    commonName: top.common_name,
    san,
    notBefore: top.not_before,
    notAfter: top.not_after,
    ...certificateDays({ notBefore: top.not_before, notAfter: top.not_after }),
    serialNumber: top.serial_number,
    source: 'crt.sh',
    ctLogUrl: `https://crt.sh/?id=${top.id}`
  };
}
