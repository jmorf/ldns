import { extensionState } from '$lib/state/extension-state.svelte';
import { csvCell } from '@ldns/core/csv';
import { RECORD_TYPE_ORDER } from '@ldns/core/constants';
import { generateZoneFile } from '@ldns/core/zone-file';
import type { DnsData, DnsRecordResult } from '@ldns/core/types';

interface FullExport {
  domain: string;
  endpoint: string;
  exportedAt: string;
  appVersion: string;
  dns: unknown;
  dnsIssues: unknown;
  dnsCheckedAt: string | null;
  rdap: unknown;
  email: unknown;
  server: unknown;
  propagation: unknown;
  subdomains: unknown;
  dkim: unknown;
  asn: unknown;
  geo: unknown;
}

declare const __APP_VERSION__: string;

export function buildExport(): FullExport {
  return {
    domain: extensionState.domain,
    endpoint: extensionState.endpoint,
    exportedAt: new Date().toISOString(),
    appVersion: __APP_VERSION__,
    dns: extensionState.dnsState.data,
    dnsIssues: extensionState.dnsIssues,
    dnsCheckedAt: extensionState.dnsCheckedAt ? new Date(extensionState.dnsCheckedAt).toISOString() : null,
    rdap: extensionState.rdapState.data,
    email: extensionState.emailState.data,
    server: extensionState.serverState.data,
    propagation: extensionState.propagationState.data,
    subdomains: extensionState.subdomainState.data,
    dkim: extensionState.dkimState.data,
    asn: extensionState.asnState.data,
    geo: extensionState.geoState.data
  };
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadJson(): void {
  const data = buildExport();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  downloadBlob(blob, `ldns-${extensionState.domain || 'lookup'}-${Date.now()}.json`);
}

function dnsToCsv(data: DnsData): string {
  const header = ['type', 'data', 'ttl', 'owner'];
  const rows: string[] = [header.join(',')];
  const orderedTypes = RECORD_TYPE_ORDER;
  const seen = new Set<string>();
  const emit = (type: string, records: DnsRecordResult[]) => {
    for (const r of records) {
      rows.push([csvCell(type), csvCell(r.data), csvCell(String(r.ttl)), csvCell(r.owner ?? extensionState.domain)].join(','));
    }
  };
  for (const type of orderedTypes) {
    if (data[type]?.length) {
      emit(type, data[type]);
      seen.add(type);
    }
  }
  for (const [type, records] of Object.entries(data)) {
    if (!seen.has(type) && records.length) emit(type, records);
  }
  return rows.join('\n');
}

export function downloadDnsCsv(): void {
  const data = extensionState.dnsState.data;
  if (!data) return;
  const csv = dnsToCsv(data);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  downloadBlob(blob, `ldns-${extensionState.domain || 'lookup'}-dns-${Date.now()}.csv`);
}

export function downloadZoneFile(): void {
  const data = extensionState.dnsState.data;
  if (!data) return;
  const domain = extensionState.domain;
  const zone = generateZoneFile(domain, data);
  const blob = new Blob([zone], { type: 'text/plain;charset=utf-8' });
  downloadBlob(blob, `${domain}.zone`);
}

export async function copyJson(): Promise<void> {
  await navigator.clipboard.writeText(JSON.stringify(buildExport(), null, 2));
}
