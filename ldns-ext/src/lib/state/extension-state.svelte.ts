import type {
  DnsData,
  ParsedRdapData,
  EmailData,
  DnsEndpoint,
  ToolState,
  RecentSearch,
  Theme,
  ServerAnalysis,
  SubdomainResult,
  Settings,
  DkimResult,
  AsnInfo
} from '@ldns/core/types';
import { queryDnsDetailed, type DnsIssue } from '@ldns/core/dns-query';
import { queryRdap } from '@ldns/core/rdap-query';
import { queryEmailRecords } from '@ldns/core/email-query';
import {
  isValidDomain,
  getRootDomain,
  extractDomainFromUrl
} from '@ldns/core/domain-parser';
import { DEFAULT_RECORD_TYPES } from '@ldns/core/constants';
import { analyzeServer } from '@ldns/core/server-info';
import { diffDns, dnsSnapshot, queryAllProviders, type PropagationData } from '@ldns/core/dns-propagation';
import { discoverSubdomains } from '@ldns/core/subdomain-query';
import { queryDkim } from '@ldns/core/dkim-query';
import { evaluateSpf, type SpfEvaluation } from '@ldns/core/spf-eval';
import { checkDnssec, type DnssecCheck } from '@ldns/core/dnssec-check';
import { lookupCaaPolicy, type CaaPolicy, checkCaaAgainstIssuer, type CaaIssuerCheck } from '@ldns/core/caa-check';
import { fetchTlsCertificate } from '@ldns/core/tls-query';
import { lookupAsnBatch } from '@ldns/core/asn-query';
import { specialIpLabel } from '@ldns/core/ip';
import { lookupPtrBatch } from '@ldns/core/ptr';
import { lookupGeo, type GeoInfo } from '@ldns/core/geo-query';
import {
  DEFAULT_SETTINGS,
  getRecentSearches,
  saveRecentSearch,
  recordLookup,
  clearRecentSearches,
  getEndpointPreference,
  setEndpointPreference,
  getThemePreference,
  setThemePreference,
  getSettings,
  setSettings,
  cacheGet,
  cacheSet
} from '$lib/utils/storage';
import { applySidePanelMode } from '$lib/utils/sidepanel';

// Firefox exposes data consent through its WebExtensions API.
declare const browser: {
  permissions: { request(options: { data_collection: string[] }): Promise<boolean> };
};

export type TabName = 'dns' | 'rdap' | 'email' | 'server' | 'subdomains';

const idleState = <T>(): ToolState<T> => ({ loading: false, error: '', data: null, hasData: false });
const loadingState = <T>(): ToolState<T> => ({ loading: true, error: '', data: null, hasData: false });

class ExtensionState {
  domain = $state('');
  inputDomain = $state('');
  activeTab = $state<TabName>('dns');
  endpoint = $state<DnsEndpoint>('cloudflare');
  theme = $state<Theme>('system');
  systemPrefersDark = $state(true);
  useHttpForServer = $state(false);
  recentSearches = $state.raw<RecentSearch[]>([]);

  // Resolved theme, what's actually applied. Tracks system preference when
  // `theme === 'system'`, otherwise mirrors the explicit choice.
  get resolvedTheme(): 'dark' | 'light' {
    if (this.theme === 'system') return this.systemPrefersDark ? 'dark' : 'light';
    return this.theme;
  }

  settings = $state<Settings>({ ...DEFAULT_SETTINGS });

  // Query results are replaced as a unit. Avoid proxying each record in large responses.
  private baseline?: DnsData;
  dnsIssues = $state.raw<Record<string, DnsIssue>>({});
  dnsChanges = $state.raw<ReturnType<typeof diffDns> | null>(null);
  dnsCheckedAt = $state(0);
  caaPolicy = $state.raw<ToolState<CaaPolicy>>(idleState());
  dnsState = $state.raw<ToolState<DnsData>>(idleState());
  rdapState = $state.raw<ToolState<ParsedRdapData>>(idleState());
  emailState = $state.raw<ToolState<EmailData>>(idleState());
  serverState = $state.raw<ToolState<ServerAnalysis>>(idleState());
  propagationState = $state.raw<ToolState<PropagationData>>(idleState());
  subdomainState = $state.raw<ToolState<SubdomainResult>>(idleState());
  dkimState = $state.raw<ToolState<DkimResult>>(idleState());
  asnState = $state.raw<ToolState<Record<string, AsnInfo>>>(idleState());
  ptrState = $state.raw<ToolState<Record<string, string | null>>>(idleState());
  geoState = $state.raw<ToolState<GeoInfo>>(idleState());
  spfEvalState = $state.raw<ToolState<SpfEvaluation>>(idleState());
  dnssecState = $state.raw<ToolState<DnssecCheck>>(idleState());
  caaCheckState = $state.raw<ToolState<CaaIssuerCheck>>(idleState());

  propagationMode = $state(false);

  // One signal per tab lets related queries share requests and cancel together.
  private loads = new Map<TabName | 'propagation', { controller: AbortController; work: Promise<unknown> }>();

  get isValidDomain(): boolean {
    return isValidDomain(this.domain);
  }

  get rootDomain(): string {
    return getRootDomain(this.domain);
  }

  async init() {
    const [recents, endpoint, theme, settings] = await Promise.all([
      getRecentSearches(),
      getEndpointPreference(),
      getThemePreference(),
      getSettings()
    ]);
    this.recentSearches = recents;
    this.endpoint = endpoint;
    this.theme = theme;
    this.settings = settings;

    // Wire up system theme preference + live updates
    if (typeof window !== 'undefined' && window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      this.systemPrefersDark = mq.matches;
      mq.addEventListener('change', (e) => {
        this.systemPrefersDark = e.matches;
        this.applyTheme();
      });
    }

    this.applyTheme();
    // Sync side-panel behavior with persisted setting on every load
    void applySidePanelMode(settings.sidePanelMode);
  }

  private applyTheme() {
    const t = this.resolvedTheme;
    document.documentElement.classList.toggle('dark', t === 'dark');
    document.documentElement.classList.toggle('light', t === 'light');
  }

  async setTheme(theme: Theme) {
    this.theme = theme;
    await setThemePreference(theme);
    this.applyTheme();
  }

  /**
   * Cycle the theme: system → light → dark → system.
   * Kept as `toggleTheme` for backwards compatibility with the header button.
   */
  async toggleTheme() {
    const next: Theme = this.theme === 'system' ? 'light' : this.theme === 'light' ? 'dark' : 'system';
    await this.setTheme(next);
  }

  async updateSettings(patch: Partial<Settings>) {
    this.settings = { ...this.settings, ...patch };
    await setSettings($state.snapshot(this.settings));
    if ('sidePanelMode' in patch) {
      await applySidePanelMode(this.settings.sidePanelMode);
    }
  }

  setDomain(input: string, tab = this.activeTab) {
    const value = input.toLowerCase().trim().replace(/\.$/, '');
    const host = isValidDomain(value) ? value : extractDomainFromUrl(value);
    this.domain = host?.replace(/\.$/, '') || value;
    this.inputDomain = this.domain;
    this.activeTab = tab;
    if (this.isValidDomain) {
      this.recentSearches = saveRecentSearch(this.domain, this.recentSearches);
      void recordLookup();
    }
    return this.startLookup();
  }

  setEndpoint(endpoint: DnsEndpoint) {
    if (this.endpoint === endpoint) return;
    this.endpoint = endpoint;
    void setEndpointPreference(endpoint);
    return this.startLookup();
  }

  setActiveTab(tab: TabName) {
    this.activeTab = tab;
    // Certificate Transparency scans require an explicit click.
    if (tab !== 'subdomains') return this.loadTab(tab);
  }

  private startLookup() {
    this.clearResults();
    if (!this.isValidDomain) return;
    if (this.propagationMode) void this.loadTab('propagation');
    const dns = this.loadTab('dns');
    if (this.activeTab === 'dns' || this.activeTab === 'subdomains') return dns;
    return Promise.all([dns, this.loadTab(this.activeTab)]);
  }

  loadTab(tab: TabName | 'propagation', force = false) {
    if (!this.isValidDomain) return;
    const existing = this.loads.get(tab);
    if (existing && !force) return existing.work;
    existing?.controller.abort();

    const controller = new AbortController();
    const { signal } = controller;
    let work: Promise<unknown>;
    switch (tab) {
      case 'dns':
        work = this.queryDns(signal, force);
        break;
      case 'rdap':
        work = Promise.all([this.queryRdap(signal, force), this.queryDnssec(signal, force)]);
        break;
      case 'email':
        work = Promise.all([
          this.queryEmail(signal, force), this.querySpfEval(signal, force), this.queryDkim(signal, force)
        ]);
        break;
      case 'server':
        work = Promise.all([this.queryServer(signal), this.queryGeo()]);
        break;
      case 'subdomains':
        work = this.querySubdomains(signal, force);
        break;
      case 'propagation':
        work = this.queryPropagation(signal, force);
        break;
    }
    this.loads.set(tab, { controller, work });
    return work;
  }

  async prepareExport() {
    if (!this.isValidDomain) return false;
    const tabs = ['dns', 'rdap', 'email', 'server'] as const;
    const work = tabs.map((tab) => this.loadTab(tab));
    await Promise.all(work);
    // Discard an export superseded by a new lookup or refresh.
    return tabs.every((tab, i) => this.loads.get(tab)?.work === work[i]);
  }

  private async run<T>(
    signal: AbortSignal,
    fn: () => Promise<T>,
    setter: (next: ToolState<T>) => void,
    options: { cacheTtlMs?: number; cacheKey?: string; force?: boolean; cacheIf?: (data: T) => boolean } = {}
  ) {
    if (options.cacheKey && options.cacheTtlMs && !options.force) {
      const cached = cacheGet<T>(options.cacheKey, options.cacheTtlMs);
      if (cached) {
        setter({ loading: false, error: '', data: cached, hasData: true });
        return;
      }
    }

    setter(loadingState<T>());
    try {
      const data = await fn();
      if (signal.aborted) return;
      setter({ loading: false, error: '', data, hasData: true });
      if (options.cacheKey && (options.cacheIf?.(data) ?? true)) cacheSet(options.cacheKey, data);
    } catch (error) {
      if (signal.aborted) return;
      setter({
        loading: false,
        error: error instanceof Error ? error.message : 'Lookup failed',
        data: null,
        hasData: false
      });
    }
  }

  private clearDnsDetails() {
    this.caaPolicy = idleState();
    this.asnState = idleState();
    this.ptrState = idleState();
    this.geoState = idleState();
    this.caaCheckState = idleState();
  }

  private async queryDns(signal: AbortSignal, force: boolean) {
    const previous = this.dnsState.data;
    this.dnsChanges = null;
    this.dnsState = loadingState();
    const key = `dns:${this.domain}:${this.endpoint}`;
    type Observation = { records: DnsData; checkedAt: number; expires: number; issues: Record<string, DnsIssue> };
    const cached = !force && cacheGet<Observation>(key, 30_000);
    let observation: Observation;
    try {
      if (cached && cached.expires > Date.now()) {
        observation = cached;
      } else {
        const answer = await queryDnsDetailed(this.domain, DEFAULT_RECORD_TYPES, undefined, this.endpoint, signal, force);
        if (signal.aborted) return;
        const checkedAt = Date.now();
        const ttl = Math.min(30, ...Object.values(answer.records).flat().map(r => r.ttl));
        const partial = Object.values(answer.issues).some(issue => issue.status === 'unavailable');
        observation = { ...answer, checkedAt, expires: checkedAt + (partial ? 0 : ttl * 1000) };
        cacheSet(key, observation);
      }
    } catch (err) {
      if (signal.aborted) return;
      const error = err instanceof Error ? err.message : 'DNS lookup failed';
      this.dnsState = { data: previous, hasData: !!previous, loading: false, error };
      return;
    }
    this.clearDnsDetails();
    const { records: data, issues, checkedAt } = observation;
    const next = dnsSnapshot(this.baseline, data, issues);
    if (force && this.baseline) this.dnsChanges = diffDns(this.baseline, next, issues);
    this.baseline = next;
    this.dnsIssues = issues;
    this.dnsCheckedAt = checkedAt;
    this.dnsState = { data, hasData: true, loading: false, error: '' };
    const ips = this.publicAddresses();
    const checks = [this.queryCaaCheck(signal, force)];
    if (ips.length) {
      checks.push(
        this.run(
          signal,
          () => lookupPtrBatch(ips, signal, this.endpoint),
          (next) => (this.ptrState = next),
          { cacheKey: `ptr:${this.endpoint}:${ips.join(',')}`, cacheTtlMs: 30_000, force }
        ),
        this.run(
          signal,
          () => lookupAsnBatch(ips, signal),
          (next) => (this.asnState = next),
          { cacheKey: `asn:${ips.join(',')}`, cacheTtlMs: 60 * 60_000, force }
        )
      );
      if (this.loads.has('server')) checks.push(this.queryGeo());
    }
    await Promise.all(checks);
  }

  private queryRdap(signal: AbortSignal, force: boolean) {
    return this.run(
      signal,
      () => queryRdap(this.domain, signal),
      (next) => (this.rdapState = next),
      { cacheKey: `rdap:${this.domain}`, cacheTtlMs: 60_000, force }
    );
  }

  private queryEmail(signal: AbortSignal, force: boolean) {
    return this.run(
      signal,
      () => queryEmailRecords(this.domain, this.endpoint, signal),
      (next) => (this.emailState = next),
      { cacheKey: `email:${this.domain}:${this.endpoint}`, cacheTtlMs: 30_000, force, cacheIf: data => !data.unavailable.length }
    );
  }

  private queryServer(signal: AbortSignal) {
    return this.run(
      signal,
      () => analyzeServer(this.domain, { useHttp: this.useHttpForServer, signal }),
      (next) => (this.serverState = next)
    );
  }

  private queryPropagation(signal: AbortSignal, force: boolean) {
    return this.run(
      signal,
      () => queryAllProviders(this.domain, undefined, signal, force),
      (next) => (this.propagationState = next),
      { cacheKey: `prop:${this.domain}`, cacheTtlMs: 30_000, force,
        cacheIf: data => !data.unreachable.length && Object.values(data.issues).every(map => !Object.values(map).some(i => i.status === 'unavailable')) }
    );
  }

  private querySubdomains(signal: AbortSignal, force: boolean) {
    const domain = this.rootDomain || this.domain;
    return this.run(
      signal,
      async () => {
        let certSpotterKey = this.settings.certSpotterKey?.trim() || undefined;
        if (certSpotterKey && location.protocol === 'moz-extension:') {
          // Ask from the Scan click, including for keys saved before this release.
          const allowed = await browser.permissions.request({ data_collection: ['authenticationInfo'] })
            .catch(() => false);
          if (!allowed) certSpotterKey = undefined;
          signal.throwIfAborted();
        }
        return discoverSubdomains(domain, { signal, certSpotter: 'race', certSpotterKey });
      },
      (next) => (this.subdomainState = next),
      // Long TTL on purpose: both CT sources are flaky and rate-limited, and
      // certificate transparency data changes on the order of days, not
      // minutes. Caching for 30 minutes keeps repeat visits off the upstreams
      // entirely. Refresh/Rescan passes force:true to bypass it.
      { cacheKey: `subs:${domain}`, cacheTtlMs: 30 * 60_000, force }
    );
  }

  private queryDkim(signal: AbortSignal, force: boolean) {
    return this.run(
      signal,
      () => queryDkim(this.domain, this.endpoint, signal),
      (next) => (this.dkimState = next),
      { cacheKey: `dkim:${this.domain}:${this.endpoint}`, cacheTtlMs: 60_000, force, cacheIf: data => !data.failed }
    );
  }

  /**
   * Count the DNS lookups an SPF evaluation would consume. Exceeding the
   * RFC 7208 limit of 10 makes receivers return permerror, silently failing
   * authentication, invisible without walking the include tree.
   */
  private querySpfEval(signal: AbortSignal, force: boolean) {
    return this.run(
      signal,
      () => evaluateSpf(this.domain, this.endpoint, signal),
      (next) => (this.spfEvalState = next),
      { cacheKey: `spf:${this.domain}:${this.endpoint}`, cacheTtlMs: 30_000, force, cacheIf: data => !data.incomplete }
    );
  }

  private queryDnssec(signal: AbortSignal, force: boolean) {
    return this.run(
      signal,
      () => checkDnssec(this.domain, this.endpoint, signal),
      (next) => (this.dnssecState = next),
      { cacheKey: `dnssec:${this.domain}:${this.endpoint}`, cacheTtlMs: 60_000, force }
    );
  }

  checkParentCaa() {
    const signal = this.loads.get('dns')?.controller.signal;
    if (!signal || this.dnsIssues.CAA) return;
    return this.run(signal, () => lookupCaaPolicy(this.domain, [], this.endpoint, signal),
      next => { this.caaPolicy = next; });
  }

  private async queryCaaCheck(signal: AbortSignal, force: boolean) {
    const caa = this.dnsState.data?.CAA ?? [];
    if (caa.length === 0) {
      this.caaCheckState = idleState();
      return;
    }
    const domain = this.domain;
    return this.run(
      signal,
      async () => {
        // Exact-name crt.sh query (fast path), unlike subdomain discovery's
        // wildcard search.
        const cert = await fetchTlsCertificate(domain, signal).catch(() => null);
        return checkCaaAgainstIssuer(caa.map((r) => r.data), cert?.issuer ?? null);
      },
      (next) => (this.caaCheckState = next),
      { cacheKey: `caa:${this.domain}:${this.endpoint}:${JSON.stringify(caa)}`, cacheTtlMs: 5 * 60_000, force }
    );
  }

  private publicAddresses() {
    const data = this.dnsState.data;
    const ips = [...(data?.A ?? []), ...(data?.AAAA ?? [])].map(r => r.data);
    return [...new Set(ips)].filter(ip => !specialIpLabel(ip));
  }

  private async queryGeo() {
    const signal = this.loads.get('dns')?.controller.signal;
    if (!signal || this.geoState.loading || this.geoState.hasData) return;
    const [ip] = this.publicAddresses();
    if (!ip) return;
    return this.run(
      signal,
      () => lookupGeo(ip, signal),
      (next) => (this.geoState = next),
      { cacheKey: `geo:${ip}`, cacheTtlMs: 60 * 60_000 }
    );
  }

  async clearRecent() {
    this.recentSearches = [];
    await clearRecentSearches();
  }

  private clearResults() {
    for (const { controller } of this.loads.values()) controller.abort();
    this.loads.clear();
    this.clearDnsDetails();
    this.baseline = undefined;
    this.dnsIssues = {};
    this.dnsChanges = null;
    this.dnsCheckedAt = 0;
    this.dnsState = idleState();
    this.rdapState = idleState();
    this.emailState = idleState();
    this.serverState = idleState();
    this.propagationState = idleState();
    this.subdomainState = idleState();
    this.dkimState = idleState();
    this.spfEvalState = idleState();
    this.dnssecState = idleState();
  }

  reset() {
    this.clearResults();
    this.domain = '';
    this.inputDomain = '';
    this.propagationMode = false;
  }
}

export const extensionState = new ExtensionState();
