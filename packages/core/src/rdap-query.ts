import type { ParsedRdapData, RdapResponse, RdapEvent, RdapEntity, VCardProperty } from './types';
import { registrationDomain } from './domain-parser';
import { fetchJson } from './fetch-utils';
import { getRdapBaseUrl } from './rdap-bootstrap';
import { UpstreamError } from './upstream-errors';

const RDAP_TIMEOUT_MS = 15_000;

export class NoRdapService extends Error {}

export async function queryRdap(domain: string, signal?: AbortSignal): Promise<ParsedRdapData> {
  // Get the registrable domain (root domain without subdomain), punycoded,
  // RDAP servers expect the ASCII form of IDN domains.
  const rootDomain = registrationDomain(domain);

  // Resolve the registry's own RDAP server from IANA's bootstrap file and
  // query it directly. No rdap.org proxy hop: it added nothing but latency
  // and a second point of failure, since it consults this same file.
  const baseUrl = await getRdapBaseUrl(rootDomain, signal);
  if (!baseUrl) {
    const tld = rootDomain.split('.').pop();
    throw new NoRdapService(`The .${tld} registry does not provide RDAP through the IANA HTTPS directory.`);
  }

  const { response, data } = await fetchJson<RdapResponse>(`${baseUrl}domain/${rootDomain}`, {
    headers: {
      'Accept': 'application/rdap+json'
    },
    redirect: 'follow',
    signal
  }, RDAP_TIMEOUT_MS);

  if (!response.ok || !data) {
    if (response.status === 404) {
      throw new Error('Domain not found. It may be unregistered, or the registry may not publish RDAP data for it.');
    }
    throw new UpstreamError(`RDAP lookup failed with HTTP ${response.status}`, {
      status: response.status,
      service: 'the domain registry'
    });
  }

  // Extract registrar from entities
  const registrarEntity = (data.entities || []).find((entity: RdapEntity) =>
    entity.roles?.includes('registrar') ||
    entity.roles?.includes('registration')
  );

  let registrarName = null;
  if (registrarEntity) {
    const vcardArray = registrarEntity.vcardArray || ['vcard', []];
    const vcardProps = vcardArray[1] || [];
    registrarName = findVcardValue(vcardProps, 'fn') ||
                   findVcardValue(vcardProps, 'org') ||
                   registrarEntity.handle ||
                   'Unknown Registrar';
  }

  // Parse and format RDAP data
  const parsedData: ParsedRdapData = {
    domainName: data.ldhName || rootDomain,
    status: data.status || [],
    events: parseRdapEvents(data.events || []),
    entities: parseRdapEntities(data.entities || []),
    nameservers: (data.nameservers || []).map((ns: { ldhName: string }) => ns.ldhName || ''),
    created: findEventDate(data.events || [], 'registration'),
    updated: findEventDate(data.events || [], 'last changed'),
    expires: findEventDate(data.events || [], 'expiration'),
    registrar: registrarName,
    rdapServer: response.url,
    dnssecEnabled: data.secureDNS?.delegationSigned ?? null,
    dnssecData: data.secureDNS
  };

  return parsedData;
}

/**
 * Parse RDAP events into a simpler format
 */
function parseRdapEvents(events: RdapEvent[]) {
  return events.map((event: RdapEvent) => ({
    action: event.eventAction || '',
    date: event.eventDate || '',
    actor: event.eventActor || ''
  }));
}

/**
 * Parse RDAP entities into a simpler format
 */
function parseRdapEntities(entities: RdapEntity[]) {
  return entities.map((entity: RdapEntity) => {
    const roles = entity.roles || [];
    const vcardArray = entity.vcardArray || ['vcard', []];
    const vcardProps = vcardArray[1] || [];

    const name = findVcardValue(vcardProps, 'fn');
    const org = findVcardValue(vcardProps, 'org');
    const email = findVcardValue(vcardProps, 'email');
    const tel = findVcardValue(vcardProps, 'tel');
    const country = findVcardValue(vcardProps, 'country-name');

    return {
      role: roles.join(', '),
      handle: entity.handle || '',
      name,
      org,
      email,
      tel,
      country
    };
  });
}

/**
 * Find a value in a vCard property array
 */
function findVcardValue(vcardProps: VCardProperty[], propName: string): string {
  const prop = vcardProps.find((p) => p[0] === propName);
  if (!prop) return '';

  const value = prop[3];
  if (Array.isArray(value)) {
    return value.join(', ');
  }
  return value || '';
}

/**
 * Find a date for a specific event type
 */
function findEventDate(events: RdapEvent[], eventType: string): string {
  const event = events.find((e: RdapEvent) => e.eventAction === eventType);
  return event ? event.eventDate : '';
}

/**
 * Format a date string for display
 */
export function formatRdapDate(dateString: string): string {
  if (!dateString) return 'N/A';

  // `new Date()` never throws, it yields an Invalid Date. Fall back to the
  // registry's raw string rather than rendering the literal "Invalid Date".
  const date = new Date(dateString);
  if (isNaN(date.getTime())) return dateString;
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
}

export function delegationLabel(signed: boolean | null) {
  return signed == null ? 'Not reported' : signed ? 'DS published' : 'No DS reported';
}

/** Interpret both RDAP status names and legacy EPP codes. Keep unknown codes visible. */
export function registrationStatus(value: string): string {
  const code = value.toLowerCase().replace(/[\s-]/g, '');
  const action = /^(client|server)(delete|renew|transfer|update)prohibited$/.exec(code);
  if (action) {
    const authority = action[1] === 'client' ? 'Registrar' : 'Registry';
    const names: Record<string, string> = { delete: 'deletion', renew: 'renewal', transfer: 'transfer', update: 'updates' };
    return `${authority} blocks ${names[action[2]]}`;
  }
  const statuses: Record<string, string> = {
    active: 'Active', ok: 'Active', inactive: 'No nameservers delegated',
    clienthold: 'Registrar suspended DNS', serverhold: 'Registry suspended DNS',
    redemptionperiod: 'Restoration may be possible. Contact the registrar promptly.',
    pendingdelete: 'Deletion pending', pendingtransfer: 'Transfer pending',
    pendingrenew: 'Renewal pending', pendingrestore: 'Restoration pending',
    pendingcreate: 'Creation pending', pendingupdate: 'Update pending',
    autorenewperiod: 'Auto-renewal grace period', addperiod: 'Registration grace period',
    renewperiod: 'Renewal grace period', transferperiod: 'Transfer grace period'
  };
  return Object.hasOwn(statuses, code) ? statuses[code] : value;
}
