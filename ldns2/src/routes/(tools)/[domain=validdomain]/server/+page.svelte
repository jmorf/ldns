<script lang="ts">
  import { getDomain } from '#lib/state.svelte.ts';
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import { proxy, lookupByIp, type ServerResult, type AsnResponse } from '#lib/proxy-client.ts';
  import ToolPage from '#lib/components/ToolPage.svelte';
  import RefreshButton from '#lib/components/RefreshButton.svelte';
  import ShareButton from '#lib/components/ShareButton.svelte';
  import SkeletonRows from '#lib/components/SkeletonRows.svelte';
  import { specialIpLabel } from '@ldns/core/ip';
  import AsnInline from '#lib/components/AsnInline.svelte';
  import SectionHeader from '#lib/components/SectionHeader.svelte';
  import SEO from '#lib/components/SEO.svelte';
  import FaqJsonLd from '#lib/components/FaqJsonLd.svelte';
  import { generateServerFaqJsonLd } from '#lib/utils/faqJsonLd.ts';
  import { getResponseTimeColor, getStatusColor, formatResponseTime } from '@ldns/core/server-info';

  const domain = getDomain();

  let result = $state<ServerResult | null>(null);
  let loading = $state(false);
  let error = $state('');
  let useHttp = $state(false);
  let asnByIp = $state<Record<string, AsnResponse>>({});

  async function load(force = false) {
    if (!domain.name || !domain.isValid) return;
    loading = true;
    error = '';
    try {
      if (!result || force) {
        asnByIp = {};
        if (force) domain.resetToolState('dns');
        void domain.lookupAddresses()
          .then(ips => lookupByIp(ips, proxy.asn, domain.signal, force))
          .then(data => { asnByIp = data; });
      }
      result = await proxy.server(domain.name, useHttp, { signal: domain.signal, force });
    } catch (e) {
      error = e instanceof Error ? e.message : 'Server lookup failed';
    } finally {
      loading = false;
    }
  }

  function handleRefresh() {
    return load(true);
  }

  function toggleHttp() {
    useHttp = !useHttp;
    load();
  }

  onMount(() => {
    if (!result) load();
  });

  const colorMap = { green: 'text-ok-400', yellow: 'text-warn-400', red: 'text-bad-400', gray: 'text-fg-muted' } as const;
  const bgMap = {
    green: 'bg-ok-500/15 border-ok-500/30 text-ok-400',
    yellow: 'bg-warn-500/15 border-warn-500/30 text-warn-400',
    red: 'bg-bad-500/15 border-bad-500/30 text-bad-400',
    gray: 'bg-surface-3 border-line-strong text-fg-muted'
  } as const;
  const techCategoryClass = {
    cdn: 'bg-primary-500/10 text-primary-300 border-primary-500/30',
    server: 'bg-surface-3 text-fg border-line-strong',
    framework: 'bg-ok-500/10 text-ok-400 border-ok-500/30',
    platform: 'bg-warn-500/10 text-warn-400 border-warn-500/30',
    hosting: 'bg-surface-3 text-fg-muted border-line-strong'
  } as const;
  const auditClass = {
    ok: 'bg-ok-500/15 text-ok-400 border-ok-500/30',
    warn: 'bg-warn-500/15 text-warn-400 border-warn-500/30',
    bad: 'bg-bad-500/15 text-bad-400 border-bad-500/30'
  } as const;

  const success = $derived(result && result.ok ? result : null);
  const failure = $derived(result && !result.ok ? result : null);
  const dnsData = $derived(domain.toolState.dns?.data);
  const ipv4: string[] = $derived(dnsData?.A?.map((r: { data: string }) => r.data) ?? []);
  const ipv6: string[] = $derived(dnsData?.AAAA?.map((r: { data: string }) => r.data) ?? []);

  const faqJsonLd = $derived(generateServerFaqJsonLd(domain.name, success?.info ?? null));
</script>

<SEO
  title="{page.params.domain} Server Information"
  description="Server, headers, redirects, technology stack, and security headers for {page.params.domain}."
/>

<FaqJsonLd faqData={faqJsonLd} />

<ToolPage
  eyebrow="server · response"
  title="{domain.name} Server Information"
  domainName={domain.name}
  isLoading={loading}
  error={error || (failure ? failure.error : '')}
>
  {#snippet actions()}
    <div class="flex gap-2">
      <label class="flex items-center gap-1.5 text-[11px] text-fg-muted cursor-pointer">
        <input type="checkbox" disabled={loading} checked={useHttp} onchange={toggleHttp} class="w-3.5 h-3.5" />
        Start from HTTP
      </label>
      <ShareButton />
      <RefreshButton onClick={handleRefresh} loading={loading} variant="secondary" />
    </div>
  {/snippet}

  {#if loading && !result}
    <SkeletonRows rows={5} />
  {:else if success && success.info}
    {const info = $derived(success.info)}
    <div class="space-y-6">
      <!-- Hero stat block -->
      <div class="bg-surface border border-line rounded-xl p-5">
        <div class="flex items-end justify-between">
          <div>
            <p class="text-[10px] uppercase tracking-wider text-fg-subtle">Final response time</p>
            <p class="text-4xl font-semibold tabular-nums mt-1 {colorMap[getResponseTimeColor(info.responseTime)]}">
              {formatResponseTime(info.responseTime)}
            </p>
          </div>
          <span class="px-2.5 py-1 text-xs rounded-md border tabular-nums font-mono {bgMap[getStatusColor(info.status)]}">
            {info.status} {info.statusText}
          </span>
        </div>
        <p class="text-xs text-fg-muted mt-2">
          {#if success.redirects?.redirectCount}
            Total including redirects · {formatResponseTime(success.redirects.totalTime)} ·
          {/if}
          {#if info.observedAt}Checked from LDNS on {new Date(info.observedAt).toLocaleString()}{/if}
        </p>
        <p class="text-[11px] text-fg-subtle mt-3 truncate font-mono" title={info.url}>{info.url}</p>
      </div>

      <!-- Tech stack -->
      {#if success.tech.length > 0 || success.altSvc.http3}
        <div class="flex flex-wrap gap-1.5">
          {#each success.tech as t}
            <span class="px-2 py-0.5 text-[11px] font-medium rounded-full border {techCategoryClass[t.category]}">{t.name}</span>
          {/each}
          {#if success.altSvc.http3}
            <span class="px-2 py-0.5 text-[11px] font-medium rounded-full border bg-ok-500/10 text-ok-400 border-ok-500/30" title={success.altSvc.raw ?? ''}>HTTP/3 advertised</span>
          {/if}
        </div>
      {/if}

      <!-- Security headers -->
      <div>
        <SectionHeader id="security-headers" title="Security Headers" />
        <div class="bg-surface border border-line rounded-xl p-4">
          <div class="flex flex-wrap gap-1.5">
            {#each success.securityHeaders as check}
              <span class="px-2 py-0.5 text-[11px] rounded-md border {auditClass[check.level]}" title="{check.key}: {check.hint}">{check.label}</span>
            {/each}
          </div>
        </div>
      </div>

      <!-- IP addresses with ASN -->
      {#if ipv4.length > 0 || ipv6.length > 0}
        <div>
          <SectionHeader id="ip-addresses" title="IP Addresses" />
          <div class="bg-surface border border-line rounded-xl divide-y divide-line">
            {#each ipv4 as ip}
              <div class="flex items-center justify-between gap-3 p-3">
                <div>
                  <span class="text-[10px] uppercase tracking-wider text-fg-subtle mr-2">IPv4</span>
                  <span class="font-mono text-sm text-fg">{ip}</span>
                </div>
                {#if specialIpLabel(ip)}
                  <span class="text-xs text-fg-muted">{specialIpLabel(ip)}</span>
                {:else}
                  <AsnInline info={asnByIp[ip] ?? null} />
                {/if}
              </div>
            {/each}
            {#each ipv6 as ip}
              <div class="flex items-center justify-between gap-3 p-3">
                <div class="min-w-0">
                  <span class="text-[10px] uppercase tracking-wider text-fg-subtle mr-2">IPv6</span>
                  <span class="font-mono text-sm text-fg truncate inline-block max-w-[260px] align-middle" title={ip}>{ip}</span>
                </div>
                {#if specialIpLabel(ip)}
                  <span class="text-xs text-fg-muted">{specialIpLabel(ip)}</span>
                {:else}
                  <AsnInline info={asnByIp[ip] ?? null} />
                {/if}
              </div>
            {/each}
          </div>
        </div>
      {/if}

      <!-- Redirect chain -->
      <div>
        <SectionHeader id="redirect-chain" title="Redirect Chain" />
        <div class="bg-surface border border-line rounded-xl p-4">
          {#if success.redirects && success.redirects.redirectCount > 0}
            <div class="space-y-2">
              {#each success.redirects.hops as hop, i}
                <div class="flex items-start gap-3">
                  <span class="w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-medium border {bgMap[getStatusColor(hop.status)]}">{i + 1}</span>
                  <div class="flex-1 min-w-0">
                    <div class="flex items-center gap-2">
                      <span class="text-xs font-mono tabular-nums {colorMap[getStatusColor(hop.status)]}">{hop.status}</span>
                      <span class="text-[10px] text-fg-subtle tabular-nums">{formatResponseTime(hop.responseTime)}</span>
                    </div>
                    <p class="text-xs text-fg-muted truncate" title={hop.url}>{hop.url}</p>
                    <p class="text-[11px] text-fg-subtle truncate" title={hop.location}>→ {hop.location}</p>
                  </div>
                </div>
              {/each}
              <div class="flex items-start gap-3">
                <span class="w-6 h-6 rounded-full flex items-center justify-center border {bgMap[getStatusColor(success.redirects.finalStatus)]}">
                  <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                  </svg>
                </span>
                <div class="flex-1 min-w-0">
                  <span class="text-xs font-mono tabular-nums {colorMap[getStatusColor(success.redirects.finalStatus)]}">
                    {success.redirects.finalStatus} {success.redirects.finalStatusText}
                  </span>
                  <p class="text-xs text-fg-muted truncate" title={success.redirects.finalUrl}>{success.redirects.finalUrl}</p>
                </div>
              </div>
            </div>
          {:else}
            <p class="text-xs text-fg-subtle">No redirects detected: direct connection to {info.url}.</p>
          {/if}
        </div>
      </div>

      <!-- Cache info -->
      {#if info.cacheControl || info.etag || info.age !== null || info.lastModified}
        <div>
          <SectionHeader id="cache" title="Cache" />
          <div class="bg-surface border border-line rounded-xl divide-y divide-line">
            {#if info.cacheControl}
              <div class="flex justify-between items-start gap-3 p-3 text-xs"><span class="text-[10px] text-fg-subtle uppercase tracking-wider">Cache-Control</span><span class="font-mono text-fg text-right">{info.cacheControl}</span></div>
            {/if}
            {#if info.age !== null}
              <div class="flex justify-between items-center gap-3 p-3 text-xs"><span class="text-[10px] text-fg-subtle uppercase tracking-wider">Age</span><span class="font-mono text-fg tabular-nums">{info.age}s</span></div>
            {/if}
            {#if info.etag}
              <div class="flex justify-between items-center gap-3 p-3 text-xs"><span class="text-[10px] text-fg-subtle uppercase tracking-wider">ETag</span><span class="font-mono text-fg truncate max-w-[260px]" title={info.etag}>{info.etag}</span></div>
            {/if}
            {#if info.lastModified}
              <div class="flex justify-between items-center gap-3 p-3 text-xs"><span class="text-[10px] text-fg-subtle uppercase tracking-wider">Last-Modified</span><span class="font-mono text-fg">{info.lastModified}</span></div>
            {/if}
          </div>
        </div>
      {/if}

      <!-- Full headers -->
      <details class="bg-surface border border-line rounded-xl">
        <summary class="p-4 cursor-pointer text-[11px] font-semibold uppercase tracking-wider text-primary-400 hover:text-fg list-none">Public headers ({Object.keys(info.headers).length})</summary>
        <div class="px-4 pb-4 space-y-1 max-h-72 overflow-y-auto">
          {#each Object.entries(info.headers).sort((a, b) => a[0].localeCompare(b[0])) as [k, v]}
            <div class="flex justify-between items-start gap-2 text-[11px]">
              <span class="text-fg-subtle font-mono shrink-0">{k}</span>
              <span class="font-mono text-fg-muted text-right break-all">{v}</span>
            </div>
          {/each}
        </div>
      </details>

      <!-- Powered-by footer -->
      <p class="text-[10px] text-fg-subtle text-center pt-2">
        Headers fetched server-side via ldns.com. <a class="text-primary-500 hover:underline" href="/{domain.name}/headers{domain.queryConfig.search}">View public headers →</a>
      </p>
    </div>
  {/if}
</ToolPage>
