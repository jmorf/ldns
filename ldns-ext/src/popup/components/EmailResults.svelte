<script lang="ts">
  import { extensionState } from '$lib/state/extension-state.svelte';
  import LoadingState from './LoadingState.svelte';
  import ErrorState from './ErrorState.svelte';
  import EmptyState from './EmptyState.svelte';
  import RefreshButton from './RefreshButton.svelte';
  import QuickActions from './QuickActions.svelte';
  import CopyRow from './CopyRow.svelte';
  import { getSPFPolicyDescription, getPolicyColor, dmarcRequest } from '@ldns/core/parsers';
  import { emailSummary, inheritedDmarc, mxExplanation, mxStatus, tlsRptSummary } from '@ldns/core/email-query';
  import { Mail, KeyRound, Image, Lock } from 'lucide-svelte';
  import { cn } from '$lib/utils/cn';
  import { createCopied } from '$lib/utils/copied.svelte';
  import { safeHttpUrl } from '$lib/utils/url';
  import { toneBadge } from '$lib/utils/status';

  const data = $derived(extensionState.emailState.data);
  const dkim = $derived(extensionState.dkimState.data);
  const spfEval = $derived(extensionState.spfEvalState.data);

  const copied = createCopied();

  const getPolicyBadgeClass = (policy: string) => toneBadge[getPolicyColor(policy)];

</script>

<div class="space-y-2.5">
  {#if extensionState.emailState.loading}
    <LoadingState message="Analyzing email configuration…" />
  {:else if extensionState.emailState.error}
    <ErrorState
      message={extensionState.emailState.error}
      service="the DNS resolver"
      onRetry={() => extensionState.loadTab('email', true)}
    />
  {:else if data}
    <div class="flex items-center justify-between pb-2 border-b border-line">
      <span class="text-xs text-fg-muted break-all">Mail DNS for {extensionState.domain}</span>
      <RefreshButton onClick={() => extensionState.loadTab('email', true)} loading={extensionState.emailState.loading} />
    </div>
    {#if extensionState.rootDomain && extensionState.domain !== extensionState.rootDomain}
      <button class="text-xs text-primary-400 hover:underline"
        onclick={() => extensionState.setDomain(extensionState.rootDomain, 'email')}>
        Check mail for {extensionState.rootDomain}
      </button>
    {/if}
    <div class="grid grid-cols-3 gap-1.5">
      {#each emailSummary(extensionState.domain, data) as stat}
        <div class="rounded-lg bg-surface-2 p-2">
          <div class="text-[10px] text-fg-subtle">{stat.label}</div>
          <span class={cn('text-[11px] font-semibold', stat.tone === 'bad' && 'text-bad-400', stat.tone === 'warn' && 'text-warn-400')}>
            {stat.value}
          </span>
        </div>
      {/each}
    </div>
    {#if data.unavailable.length}
      <p class="text-xs text-warn-400">Incomplete results. Could not check {data.unavailable.join(', ')}.</p>
    {/if}
    {#if !data.unavailable.includes('MX') && mxStatus(data.mx) !== 'explicit'}
      <p class="text-xs text-fg-muted">{data.nonexistent ? 'Domain does not exist (NXDOMAIN).' : mxExplanation[mxStatus(data.mx)]}</p>
    {/if}
    {#if data.spf.length > 1}
      <p class="text-xs text-bad-400">Multiple SPF records. Publish a single SPF policy.</p>
      {#each data.spf as record}
        <p class="text-[10px] font-mono break-all">{record.data}</p>
      {/each}
    {/if}

    <!-- Provider -->
    {#if data.provider}
      <div class="card fade-in-up">
        <div class="flex items-center gap-1.5 mb-1">
          <Mail class="w-3.5 h-3.5 text-primary-400" />
          <h3 class="section-title">Likely mail provider</h3>
        </div>
        <p class="text-sm text-fg">{data.provider}</p>
      </div>
    {/if}

    <!-- MX Records -->
    {#if data.mx.length > 0}
      <div class="card">
        <h3 class="section-title mb-2">MX</h3>
        <div class="space-y-1">
          {#each data.mx as record}
            <CopyRow value={record.data} k={`mx-${record.data}`} {copied} class="px-2 py-1 -mx-2 rounded-lg" label="Copy MX record">
              <p class="text-xs text-fg font-mono truncate flex-1">{record.data}</p>
            </CopyRow>
          {/each}
        </div>
      </div>
    {/if}

    <!-- SPF -->
    {#if data.spfAnalysis}
      <div class="card">
        <div class="flex items-center justify-between mb-1.5">
          <h3 class="section-title">SPF</h3>
          <span class={cn('px-1.5 py-0.5 text-[10px] rounded-md border', getPolicyBadgeClass(data.spfAnalysis.policy))}>
            {data.spfAnalysis.policy}
          </span>
        </div>
        <p class="text-[10px] text-fg-subtle mb-2">{getSPFPolicyDescription(data.spfAnalysis.policy)}</p>
        {#if data.spfAnalysis.providers.length > 0}
          <div class="flex flex-wrap gap-1 mb-2">
            {#each data.spfAnalysis.providers as provider}
              <span class="px-1.5 py-0.5 text-[10px] bg-surface-3 text-fg-muted rounded-md">{provider}</span>
            {/each}
          </div>
        {/if}
        <!-- DNS lookup budget: exceeding 10 makes receivers return permerror,
             which fails SPF even though the record looks fine. -->
        {#if spfEval}
          {const over = $derived(spfEval.exceeded)}
          <div class="pt-2 border-t border-line">
            <div class="flex items-center justify-between mb-1">
              <span class="text-[10px] text-fg-subtle">Estimated maximum lookups</span>
              <span class={cn('text-[10px] font-mono tnum font-semibold', over ? 'text-bad-400' : spfEval.incomplete || spfEval.lookups >= 8 ? 'text-warn-400' : 'text-ok-400')}>
                {spfEval.lookups} / {spfEval.limit}
              </span>
            </div>
            <div class="h-1 rounded-full bg-surface-3 overflow-hidden">
              <div
                class={cn('h-full rounded-full transition-all', over ? 'bg-bad-500' : spfEval.incomplete || spfEval.lookups >= 8 ? 'bg-warn-500' : 'bg-ok-500')}
                style={`width: ${Math.min(100, (spfEval.lookups / spfEval.limit) * 100)}%`}
              ></div>
            </div>
            {#if over}
              <p class="text-[10px] text-bad-400 mt-1 leading-relaxed">
                A path using more than 10 DNS terms returns permerror. Earlier matches can stop the check.
              </p>
            {:else if spfEval.lookups >= 8}
              <p class="text-[10px] text-warn-400 mt-1 leading-relaxed">Close to the limit of {spfEval.limit}. Adding another provider may break SPF.</p>
            {/if}
            {#if spfEval.incomplete}
              <p class="text-[10px] text-warn-400 mt-1">Incomplete estimate. Some SPF branches could not be evaluated.</p>
            {/if}
            {#if spfEval.voidExceeded}
              <p class="text-[10px] text-warn-400 mt-1 leading-relaxed">{spfEval.voidLookups} void lookups (limit {spfEval.voidLimit}): some includes resolve to nothing.</p>
            {/if}
            {#if spfEval.loops.length > 0}
              <p class="text-[10px] text-bad-400 mt-1 leading-relaxed">Include loop via {spfEval.loops.join(', ')}.</p>
            {/if}
          </div>
        {:else if extensionState.spfEvalState.error}
          <p class="text-xs text-warn-400">SPF lookup estimate unavailable.</p>
        {/if}
        <div class="pt-2 border-t border-line">
          <p class="text-[10px] text-fg-subtle font-mono break-all leading-relaxed">{data.spfAnalysis.raw}</p>
        </div>
      </div>
    {/if}

    {#each data.dmarcConflicts as source}
      <p class="text-xs text-bad-400">Multiple policies at _dmarc.{source}. That set is ignored.</p>
    {/each}
    {#if data.dmarcAnalysis}
      {const d = $derived(data.dmarcAnalysis)}
      {const inherited = $derived(inheritedDmarc(extensionState.domain, data))}
      <div class="card space-y-1.5 text-[11px]">
        <h3 class="section-title">DMARC {inherited ? 'inherited' : 'published'}</h3>
        <p class="font-mono break-all">_dmarc.{data.dmarcSource}</p>
        <p>Published p={d.policy}{d.tags.sp ? `, sp=${d.tags.sp}` : ''}{d.tags.np ? `, np=${d.tags.np}` : ''}</p>
        {#if d.issues.length}
          <p class="text-warn-400">{d.issues.join('. ')}</p>
        {:else}
          <p>{d.testing ? 'Testing (t=y). ' : ''}Requested action{inherited ? data.nonexistent ? ' for nonexistent subdomains' : ' for existing subdomains' : ''} is {dmarcRequest(d, inherited, data.nonexistent)}.</p>
        {/if}
        {#if d.tags.pct !== undefined}
          <p class="text-fg-muted">Legacy pct={d.tags.pct}. RFC 9989 retired this tag.</p>
        {/if}
        {#if d.tags.rua}<p class="text-fg-muted break-all">Reports to {d.tags.rua}</p>{/if}
      </div>
    {/if}

    {#if !data.unavailable.includes('TLS-RPT')}
      <div class="card space-y-1">
        <h3 class="section-title">TLS-RPT</h3>
        <p class="text-[11px] text-fg-muted break-all">{tlsRptSummary(data.tlsRpt)}</p>
      </div>
    {/if}

    <!-- MTA-STS -->
    {#if data.mtaSts.length > 0}
      <div class="card">
        <div class="flex items-center gap-1.5 mb-1.5">
          <Lock class="w-3.5 h-3.5 text-primary-400" />
          <h3 class="section-title">MTA-STS</h3>
        </div>
        <p class="text-[10px] text-fg-muted">Only DNS was checked. The HTTPS policy file was not verified.</p>
        {#each data.mtaSts as record}
          <p class="text-[10px] text-fg-muted font-mono break-all leading-relaxed">{record.data.replace(/^"(.+)"$/, '$1')}</p>
        {/each}
      </div>
    {/if}

    <!-- BIMI -->
    {#if data.bimi.length > 0}
      <div class="card">
        <div class="flex items-center gap-1.5 mb-1.5">
          <Image class="w-3.5 h-3.5 text-primary-400" />
          <h3 class="section-title">BIMI</h3>
        </div>
        {#each data.bimi as record}
          {const raw = $derived(record.data.replace(/^"(.+)"$/, '$1'))}
          {const logoMatch = $derived(raw.match(/\bl=([^;]+)/i))}
          {const vmcMatch = $derived(raw.match(/\ba=([^;]+)/i))}
          <div class="space-y-1">
            {#if logoMatch}
              <div class="flex items-start gap-2 text-[10px]">
                <span class="text-fg-subtle uppercase tracking-wide">Logo</span>
                <a class="text-primary-400 hover:underline font-mono break-all" href={safeHttpUrl(logoMatch[1].trim())} target="_blank" rel="noopener noreferrer">{logoMatch[1].trim()}</a>
              </div>
            {/if}
            {#if vmcMatch}
              <div class="flex items-start gap-2 text-[10px]">
                <span class="text-fg-subtle uppercase tracking-wide">VMC</span>
                <a class="text-primary-400 hover:underline font-mono break-all" href={safeHttpUrl(vmcMatch[1].trim())} target="_blank" rel="noopener noreferrer">{vmcMatch[1].trim()}</a>
              </div>
            {/if}
            <p class="text-[10px] text-fg-muted font-mono break-all leading-relaxed pt-1 border-t border-line">{raw}</p>
          </div>
        {/each}
      </div>
    {/if}

    <!-- DKIM -->
    {#if extensionState.dkimState.loading}
      <div class="card">
        <div class="flex items-center gap-1.5 mb-1">
          <KeyRound class="w-3.5 h-3.5 text-primary-400" />
          <h3 class="section-title">DKIM</h3>
        </div>
        <p class="text-[10px] text-fg-subtle">Probing common selectors…</p>
      </div>
    {:else if extensionState.dkimState.error}
      <p class="text-xs text-warn-400">{extensionState.dkimState.error}</p>
    {:else if dkim}
      <div class="card">
        <div class="flex items-center justify-between mb-2">
          <div class="flex items-center gap-1.5">
            <KeyRound class="w-3.5 h-3.5 text-primary-400" />
            <h3 class="section-title">DKIM</h3>
          </div>
          <span class="text-[10px] text-fg-muted tnum">{dkim.found} of {dkim.probed} selectors with keys</span>
        </div>
        <div class="space-y-1.5">
          {#if !dkim.found}
            <p class="text-[11px] text-fg-muted">No published keys found at the checked selectors. Custom selectors are possible.</p>
          {/if}
          {#if dkim.failed}
            <p class="text-xs text-warn-400">Incomplete results. {dkim.failed} selector lookups failed.</p>
          {/if}
          {#each dkim.selectors as sel}
            <div class="flex items-center justify-between gap-2 text-[10px]">
              <span class="font-mono text-fg">{sel.selector}._domainkey</span>
              <span class="flex items-center gap-2 text-fg-subtle">
                {#if sel.algorithm}
                  <span class="font-mono">{sel.algorithm}</span>
                {/if}
                <span class={sel.status === 'published' ? '' : 'text-warn-400'}>{sel.status}</span>
                {#if sel.policy.split(':').includes('y')}
                  <span class="px-1 py-0.5 bg-warn-500/15 text-warn-400 rounded text-[9px]">testing</span>
                {/if}
              </span>
            </div>
          {/each}
        </div>
      </div>
    {/if}
  {:else}
    <EmptyState title="Email security" hint="Look up a domain to see SPF, DMARC, DKIM and more." />
  {/if}

  {#if data}
    <QuickActions tab="email" />
  {/if}
</div>
