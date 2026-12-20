<script lang="ts">
  import { getDomain } from '#lib/state.svelte.ts';
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import { proxy, type SecurityHeadersResponse, type TlsResponse, type ProbesResponse, type HstsPreloadResponse } from '#lib/proxy-client.ts';
  import ToolPage from '#lib/components/ToolPage.svelte';
  import RefreshButton from '#lib/components/RefreshButton.svelte';
  import ShareButton from '#lib/components/ShareButton.svelte';
  import SkeletonRows from '#lib/components/SkeletonRows.svelte';
  import SectionHeader from '#lib/components/SectionHeader.svelte';
  import SEO from '#lib/components/SEO.svelte';
  import DnssecValidation from '#lib/components/DnssecValidation.svelte';
  import CaaIssuerCheck from '#lib/components/CaaIssuerCheck.svelte';
  import { lookupCaaPolicy, type CaaPolicy } from '@ldns/core/caa-check';
  import { queryDns } from '@ldns/core/dns-query';

  const domain = getDomain();

  let securityHeaders = $state<SecurityHeadersResponse | null>(null);
  let tls = $state<TlsResponse | { ok: false; error: string } | null>(null);
  let probes = $state<ProbesResponse | null>(null);
  let hsts = $state<HstsPreloadResponse | null>(null);
  let loading = $state(true);
  let refresh = $state(0);
  let policy = $state<CaaPolicy | null>(null);

  async function load() {
    loading = true;
    securityHeaders = null;
    tls = null;
    probes = null;
    hsts = null;
    policy = null;
    const { name, signal } = domain;
    const options = { signal, force: refresh > 0 };
    const endpoint = domain.queryConfig.endpoint;
    // Each section can render as soon as its own lookup finishes.
    await Promise.allSettled([
      proxy.securityHeaders(name, options).then(value => { securityHeaders = value; }),
      proxy.tls(name, options).then(value => { tls = value; }),
      proxy.probes(name, options).then(value => { probes = value; }),
      proxy.hstsPreload(name, options).then(value => { hsts = value; }),
      queryDns(name, ['CAA'], undefined, endpoint, signal, options.force)
        .then(({ CAA }) => lookupCaaPolicy(CAA[0]?.owner || name, CAA.map(r => r.data), endpoint, signal, options.force))
        .then(result => { policy = result; })
    ]);
    loading = false;
  }

  function handleRefresh() {
    refresh += 1;
    return load();
  }

  onMount(() => { void load(); });

  const auditClass = {
    ok: 'bg-ok-500/15 text-ok-400 border-ok-500/30',
    warn: 'bg-warn-500/15 text-warn-400 border-warn-500/30',
    bad: 'bg-bad-500/15 text-bad-400 border-bad-500/30'
  } as const;

  function expiryColor(days: number): string {
    if (days < 7) return 'text-bad-400';
    if (days < 30) return 'text-warn-400';
    return 'text-ok-400';
  }
</script>

<SEO
  title="{page.params.domain} Security Information"
  description="TLS certificate, security headers, HSTS preload status, and well-known files for {page.params.domain}."
/>

{#snippet pending(rows: number)}
  {#if loading}
    <SkeletonRows {rows} />
  {:else}
    <p class="text-sm text-fg-muted">Lookup unavailable. Try refreshing.</p>
  {/if}
{/snippet}

<ToolPage
  eyebrow="security · overview"
  title="{domain.name} Security"
  domainName={domain.name}
>
  {#snippet actions()}
    <div class="flex gap-2">
      <ShareButton />
      <RefreshButton onClick={handleRefresh} loading={loading} variant="secondary" />
    </div>
  {/snippet}

    <div class="space-y-8">
      <!-- TLS / Certificate -->
      <div>
        <SectionHeader id="tls-certificate" title="01, Latest logged TLS certificate" />
        <div class="bg-surface-2 border border-line rounded-xl p-5">
          {#if tls && tls.ok}
            {const c = $derived(tls.certificate)}
            <div class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-3 text-sm">
              <div>
                <p class="text-[10px] uppercase tracking-wider text-fg-subtle">Issuer</p>
                <p class="text-fg mt-0.5">{c.issuer}</p>
              </div>
              <div>
                <p class="text-[10px] uppercase tracking-wider text-fg-subtle">Common Name</p>
                <p class="font-mono text-fg mt-0.5">{c.commonName}</p>
              </div>
              <div>
                <p class="text-[10px] uppercase tracking-wider text-fg-subtle">Valid From</p>
                <p class="text-fg mt-0.5 tnum">{c.notBefore.split('T')[0]}</p>
              </div>
              <div>
                <p class="text-[10px] uppercase tracking-wider text-fg-subtle">Valid Until</p>
                <p class="mt-0.5 tnum {expiryColor(c.daysUntilExpiry)}">
                  {c.notAfter.split('T')[0]} <span class="text-xs">({c.daysUntilExpiry} days)</span>
                </p>
              </div>
              {#if c.san.length > 0}
                <div class="md:col-span-2">
                  <p class="text-[10px] uppercase tracking-wider text-fg-subtle mb-1">Subject Alternative Names ({c.san.length})</p>
                  <div class="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                    {#each c.san as name}
                      <span class="px-2 py-0.5 text-[11px] font-mono bg-surface-3 text-fg-muted rounded border border-line">{name}</span>
                    {/each}
                  </div>
                </div>
              {/if}
              <div class="md:col-span-2 pt-3 border-t border-line">
                <p class="text-[11px] text-fg-subtle">
                  Cert data via <a class="text-primary-400 hover:underline" href={c.ctLogUrl} target="_blank" rel="noopener noreferrer">crt.sh CT log</a> · latest by validity start. The live server may use a different certificate.
                  {#if tls.observedAt}Checked {new Date(tls.observedAt).toLocaleString()}.{/if}
                </p>
              </div>
            </div>
          {:else if tls && !tls.ok}
            <p class="text-sm text-fg-muted">{tls.error}</p>
          {:else}
            {@render pending(3)}
          {/if}
        </div>
      </div>

      <!-- Security headers -->
      <div>
        <SectionHeader id="caa-policy" title="02, CAA Policy" />
        {#if policy}
          <CaaIssuerCheck {policy} certIssuer={tls && tls.ok ? tls.certificate.issuer : null} />
        {:else}
          {@render pending(2)}
        {/if}
      </div>

      <div>
        <SectionHeader id="dnssec" title="03, DNSSEC" />
        {#key refresh}
          <DnssecValidation domain={domain.name} endpoint={domain.queryConfig.endpoint} />
        {/key}
      </div>

      <div>
        <SectionHeader id="security-headers" title="04, Response Security Headers" />
        <div class="bg-surface-2 border border-line rounded-xl p-5">
          {#if securityHeaders}
            <p class="text-xs text-fg-muted break-all mb-2">HTTP {securityHeaders.status} · {securityHeaders.url} {#if securityHeaders.observedAt}· Checked {new Date(securityHeaders.observedAt).toLocaleString()}{/if}</p>
            <div class="space-y-2">
              {#each securityHeaders.audit as check}
                <div class="flex items-start justify-between gap-3 py-2 border-b border-line last:border-0">
                  <div class="flex-1 min-w-0">
                    <div class="flex items-center gap-2">
                      <span class="font-mono text-xs text-fg">{check.label}</span>
                      <span class="px-1.5 py-0.5 text-[10px] rounded border {auditClass[check.level]}">
                        {check.level === 'ok' ? 'present' : check.level === 'warn' ? 'partial' : 'absent'}
                      </span>
                    </div>
                    <p class="text-[11px] text-fg-subtle mt-0.5">{check.hint}</p>
                    {#if check.value}<p class="text-[11px] font-mono text-fg-muted mt-1 break-all">{check.value}</p>{/if}
                  </div>
                </div>
              {/each}
            </div>
          {:else}
            {@render pending(4)}
          {/if}
        </div>
      </div>

      <!-- HSTS Preload -->
      <div>
        <SectionHeader id="hsts-preload" title="05, HSTS Preload List" />
        <div class="bg-surface-2 border border-line rounded-xl p-5 flex items-center justify-between">
          <div>
            <p class="text-[11px] text-fg-subtle">Status against the public HSTS preload list</p>
            {#if hsts}
              <p class="text-xl font-semibold mt-1 {hsts.status === 'preloaded' ? 'text-ok-400' : hsts.status === 'pending' ? 'text-warn-400' : 'text-fg-muted'}">
                {hsts.status ?? 'unknown'}
              </p>
            {:else}
              {@render pending(1)}
            {/if}
          </div>
          <a class="text-[11px] text-primary-400 hover:underline" href="https://hstspreload.org/?domain={domain.name}" target="_blank" rel="noopener noreferrer">hstspreload.org →</a>
        </div>
      </div>

      <!-- Well-known probes -->
      <div>
        <SectionHeader id="well-known" title="06, Well-Known Files" />
        <div class="bg-surface-2 border border-line rounded-xl divide-y divide-line">
          {#if probes}
            {#each probes.probes as p}
              <a href={p.url} target="_blank" rel="noopener noreferrer" class="flex items-center justify-between gap-3 p-3 hover:bg-surface-3 transition-colors">
                <div class="min-w-0">
                  <p class="font-mono text-xs text-fg">{p.path}</p>
                  <p class="text-[11px] text-fg-subtle truncate">{p.description}</p>
                </div>
                <span class="px-2 py-0.5 text-[10px] rounded border {p.status && p.status >= 200 && p.status < 300 ? auditClass.ok : 'bg-surface-3 text-fg-subtle border-line'}">
                  {p.status === null ? 'Unavailable' : p.status === 404 ? '404 · absent' : 'HTTP ' + p.status}
                </span>
              </a>
            {/each}
          {:else}
            <div class="p-5">{@render pending(3)}</div>
          {/if}
        </div>
      </div>

      <!-- Email summary -->
      <div>
        <SectionHeader id="email-summary" title="07: Email Authentication" />
        <div class="bg-surface-2 border border-line rounded-xl p-5 text-center">
          <p class="text-sm text-fg-muted">SPF, DMARC, DKIM, BIMI, and MTA-STS records live on the dedicated email page.</p>
          <a href="/{domain.name}/email{domain.queryConfig.search}" class="inline-block mt-3 px-4 py-1.5 text-sm bg-primary-500/15 text-primary-400 border border-primary-500/30 rounded-lg hover:bg-primary-500/25 transition-colors">View email records →</a>
        </div>
      </div>
    </div>
</ToolPage>
