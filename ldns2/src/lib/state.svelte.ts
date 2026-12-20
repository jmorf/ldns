import { createContext } from 'svelte';
import { lookupRegistration } from '#lib/proxy-client.ts';
import {
    ALL_ENDPOINTS, DEFAULT_RECORD_TYPES, DNS_ENDPOINTS,
    parseDomain, queryAllProviders, queryDnsDetailed, queryEmailRecords, queryRdap, diffDns, dnsSnapshot,
    type DnsData, type DnsEndpoint, type DnsRecordResult, type EmailData,
    type ParsedRdapData, type PropagationResult, type PropagationData, type ToolState, type DnsIssue
} from '@ldns/core';

export type { DnsData, DnsRecordResult, EmailData, ParsedRdapData, PropagationResult, ToolState };
export type { SPFAnalysis, DMARCAnalysis } from '@ldns/core';

/** Server info data */
export interface ServerData {
    info: {
        ip: string | null;
        httpVersion: string | null;
        server: string | null;
        location: string | null;
        lastChecked: string;
    };
    headers: Record<string, string> | null;
    ssl: {
        valid: boolean;
        issuer: string;
        subject?: string;
        validFrom: string;
        validTo: string;
        protocol: string;
        cipher: string;
    } | null;
    response: {
        time: number | null;
        size: number | null;
        status: number | null;
        redirects: number;
        corsBlocked?: boolean;
    } | null;
}

/** SSL analysis from CAA records */
export interface SSLAnalysis {
    enabled: boolean;
    grade: string;
    hasCAA: boolean;
    caaRecords: DnsRecordResult[];
    issues: string[];
    recommendations?: string[];
    score: number;
    details: string;
}

/** Email security analysis */
export interface EmailSecurityAnalysis {
    score: number;
    grade: string;
    spf: boolean;
    dmarc: boolean;
    mx: boolean;
    issues: string[];
    recommendations: string[];
}

/** Domain reputation analysis */
export interface ReputationAnalysis {
    phishtank: { status: string; checked: boolean; details?: unknown; error?: string };
    safeBrowsing: { status: string; checked: boolean; note?: string; error?: string };
    overall: { score: number; status: string; grade: string };
}

/** Certificate info from CT logs */
export interface CertificateInfo {
    id: string;
    issuer: string;
    notBefore: string;
    notAfter: string;
    commonName: string;
    nameValue: string;
}

/** Subdomain discovery results */
export interface SubdomainDiscovery {
    loading: boolean;
    subdomains: string[];
    certificates: CertificateInfo[];
    checked: boolean;
    error: string | null;
}

/** Security recommendation */
export interface SecurityRecommendation {
    category: string;
    priority: string;
    title: string;
    description: string;
}

/** Full security analysis data */
export interface SecurityData {
    overall: { score: number; grade: string; summary: string };
    ssl: SSLAnalysis;
    email: EmailSecurityAnalysis;
    reputation: ReputationAnalysis;
    subdomainDiscovery: SubdomainDiscovery;
    recommendations: SecurityRecommendation[];
}

/** Carry only a supported, non-default resolver to other tools for this domain. */
export function resolverQuery(endpoint: string | null) {
    return endpoint === 'google' || endpoint === 'dns-sb' ? '?ep=' + endpoint : '';
}

export class QueryConfig {
    endpoint = $state<DnsEndpoint>('cloudflare');

    get search() { return resolverQuery(this.endpoint); }
    get endpointUrl() { return DNS_ENDPOINTS[this.endpoint].url; }
    get endpointName() { return DNS_ENDPOINTS[this.endpoint].name; }
}

type Results = {
    dns: DnsData;
    email: EmailData;
    rdap: ParsedRdapData;
    propagation: PropagationData;
    server: ServerData;
    security: SecurityData;
};
type Tool = keyof Results;

function emptyState(error = '') {
    return { loading: false, error, data: null, hasData: false };
}

const allTypes = [...DEFAULT_RECORD_TYPES, 'DNSKEY', 'HTTPS'];

/** One instance per domain layout. Never shared between requests or preloaded routes. */
export class DomainName {
    readonly queryConfig = new QueryConfig();
    private readonly parsed;
    private readonly lifetime = new AbortController();
    get signal() { return this.lifetime.signal; }
    private readonly pending: Partial<Record<Tool, AbortController>> = {};
    private readonly records = new Map<string, { expires: number; records: DnsRecordResult[] }>();

    private refreshRequested = false;
    private baseline?: { key: string; records: DnsData };
    dnsIssues = $state.raw<Record<string, DnsIssue>>({});
    dnsChanges = $state.raw<ReturnType<typeof diffDns> | null>(null);
    cachedTypes = $state.raw<string[]>([]);
    dnsCheckedAt = $state<number | null>(null);

    toolState = $state<{ [T in Tool]: ToolState<Results[T]> }>({
        dns: emptyState(),
        email: emptyState(),
        rdap: emptyState(),
        propagation: emptyState(),
        server: emptyState(),
        security: emptyState()
    });

    constructor(readonly name: string, endpoint?: string | null) {
        this.parsed = parseDomain(name);
        if (endpoint === 'google' || endpoint === 'dns-sb') this.queryConfig.endpoint = endpoint;
    }

    get tld() { return this.parsed.tld; }
    get sld() { return this.parsed.sld; }
    get subdomain() { return this.parsed.subdomain; }
    get rootDomain() { return this.parsed.rootDomain; }
    get isValid() { return this.parsed.isValid; }

    resetToolState(tool: Tool) {
        this.pending[tool]?.abort();
        if (tool === 'dns') {
            this.refreshRequested = true;
            this.records.clear();
        }
        this.toolState[tool] = emptyState();
    }

    cancel() {
        this.lifetime.abort();
        for (const controller of Object.values(this.pending)) controller.abort();
    }

    private async run<T extends Tool>(
        tool: T,
        lookup: (signal: AbortSignal) => Promise<Results[T]>
    ): Promise<Results[T] | null> {
        if (this.signal.aborted) return null;
        this.pending[tool]?.abort();
        if (!this.isValid) {
            this.toolState[tool] = emptyState('Invalid domain');
            return null;
        }

        const controller = new AbortController();
        this.pending[tool] = controller;
        this.toolState[tool] = { ...emptyState(), loading: true };
        try {
            const data = await lookup(controller.signal);
            if (controller.signal.aborted) return null;
            this.toolState = { ...this.toolState, [tool]: { loading: false, error: '', data, hasData: true } };
            return data;
        } catch (error) {
            if (!controller.signal.aborted) {
                this.toolState[tool] = emptyState(error instanceof Error ? error.message : 'Lookup failed');
            }
            return null;
        } finally {
            if (this.pending[tool] === controller) delete this.pending[tool];
        }
    }

    lookupDnsRecordsWithToolState(
        recordTypes: string | string[] = 'ALL',
        subdomain?: string,
        endpoint = this.queryConfig.endpoint
    ) {
        const types = recordTypes === 'ALL' ? allTypes : Array.isArray(recordTypes) ? recordTypes : [recordTypes];
        const force = this.refreshRequested;
        this.refreshRequested = false;
        this.dnsChanges = null;
        this.dnsIssues = {};
        this.cachedTypes = [];
        this.dnsCheckedAt = null;

        return this.run('dns', async signal => {
            const now = Date.now();
            const cached: DnsData = {};
            const missing: string[] = [];
            for (const type of types) {
                const entry = !subdomain && this.records.get(endpoint + ':' + type);
                if (entry && entry.expires > now) cached[type] = entry.records;
                else missing.push(type);
            }

            const issues: Record<string, DnsIssue> = {};
            let fresh: DnsData = {};
            if (missing.length) {
                try {
                    const answer = await queryDnsDetailed(this.name, missing, subdomain, endpoint, signal, force);
                    fresh = answer.records;
                    Object.assign(issues, answer.issues);
                } catch (error) {
                    if (!Object.keys(cached).length || signal.aborted) throw error;
                    for (const type of missing) {
                        issues[type] = { status: 'unavailable', message: 'Resolver did not return a usable answer.' };
                    }
                }
            }
            signal.throwIfAborted();

            // Keep aliases with their answers. Requery chains together instead of
            // mixing addresses and CNAMEs from different points in time.
            if (!subdomain && !fresh.CNAME?.length) {
                for (const [type, records] of Object.entries(fresh)) {
                    const ttl = Math.min(30, ...records.map(r => r.ttl));
                    if (records.length && ttl > 0) {
                        this.records.set(endpoint + ':' + type, { expires: now + ttl * 1000, records });
                    }
                }
            }
            const data: DnsData = Object.fromEntries(types.map(type => [type, cached[type] ?? fresh[type] ?? []]));
            if (fresh.CNAME?.length) data.CNAME = fresh.CNAME;
            this.cachedTypes = Object.keys(cached);
            if (missing.length) this.dnsCheckedAt = Date.now();
            this.dnsIssues = issues;

            // One in-memory snapshot per current lookup. A failed type cannot
            // erase the last successful answer or imply a record was removed.
            const key = [endpoint, subdomain, ...types].join('|');
            const previous = this.baseline?.key === key ? this.baseline.records : undefined;
            const snapshot = dnsSnapshot(previous, data, issues);
            if (force && previous) this.dnsChanges = diffDns(previous, snapshot, issues);
            this.baseline = { key, records: snapshot };
            return data;
        });
    }

    async lookupAddresses() {
        const data = await this.lookupDnsRecordsWithToolState(['A', 'AAAA']);
        if (!data) return [];
        const addresses = [...data.A, ...data.AAAA].map(r => r.data);
        return [...new Set(addresses)];
    }

    lookupRdap(allowWhois = false) {
        const lookup = allowWhois ? lookupRegistration : queryRdap;
        return this.run('rdap', signal => lookup(this.rootDomain, signal));
    }

    lookupEmailRecords() {
        return this.run('email', signal => queryEmailRecords(this.name, this.queryConfig.endpoint, signal));
    }

    lookupPropagation(force = false) {
        return this.run('propagation', async signal => {
            const report = await queryAllProviders(this.name, DEFAULT_RECORD_TYPES, signal, force);
            if (report.unreachable.length === ALL_ENDPOINTS.length) throw new Error('No DNS provider responded');
            return report;
        });
    }
}

export const [getDomain, setDomain] = createContext<DomainName>();

// Navigation state class
class NavigationState {
    sidebarOpen = $state(false);

    toggleSidebar() {
        this.sidebarOpen = !this.sidebarOpen;
    }

    closeSidebar() {
        this.sidebarOpen = false;
    }
}

export const navigationState = new NavigationState();
