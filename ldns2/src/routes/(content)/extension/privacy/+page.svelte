<script lang="ts">
  import { ArrowLeft } from 'lucide-svelte';
  import Eyebrow from '#lib/components/Eyebrow.svelte';
  import SEO from '#lib/components/SEO.svelte';
</script>

<SEO
  title="Extension Privacy Policy"
  description="How the LDNS Chrome and Firefox extension handles lookups, local storage and browser permissions."
/>

<div class="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
  <a href="/extension" class="inline-flex items-center gap-2 text-fg-subtle hover:text-fg mb-8 text-sm transition-colors">
    <ArrowLeft class="w-4 h-4" />
    Back to extension
  </a>

  <Eyebrow text="legal" />
  <h1 class="text-3xl sm:text-4xl font-semibold tracking-tight text-fg mb-2">Privacy Policy</h1>
  <p class="text-fg-muted">LDNS browser extension. Chrome & Firefox</p>
  <p class="text-sm text-fg-subtle mt-1">Updated December 20, 2026</p>

  <div class="mt-10 space-y-10">
    <section>
      <h2 class="text-xl font-semibold text-fg mb-3">When a lookup runs</h2>
      <p class="text-fg-muted leading-relaxed">
        The extension has no lookup backend, analytics, advertising or account system. Your browser
        contacts DNS resolvers, public data services and the sites you ask it to inspect directly.
      </p>
      <p class="text-fg-muted leading-relaxed mt-2">
        Opening LDNS starts a DNS lookup for the active HTTP or HTTPS tab when it has a supported
        domain. LDNS can restore your last manual lookup for five minutes if you return to the same
        domain or open it on a tab without a web domain. The optional side panel follows the active
        tab while it displays that tab's domain. It looks up each new hostname using the selected tool and any enabled comparison.
      </p>
      <p class="text-fg-muted leading-relaxed mt-2">
        RDAP, Email and Server lookups start when you open those tabs or request a full JSON export.
        Comparison and subdomain scans require separate actions. Downloads are generated locally. Previous DNS answers stay in memory for comparison when you refresh.
      </p>
    </section>

    <section>
      <h2 class="text-xl font-semibold text-fg mb-4">What stays in the browser</h2>
      <ul class="list-disc list-inside text-fg-muted space-y-1 leading-relaxed">
        <li>Local storage holds up to ten recent searches, the selected resolver, theme and display settings, the optional CertSpotter key and counters for the review prompt.</li>
        <li>Session storage remembers the last lookup and the active tab's hostname for reopening the popup.</li>
        <li>Private windows skip saved searches, session lookups and review counts. Direct lookup requests still run.</li>
        <li>Each popup or side panel reuses up to 128 results for 30 seconds to one hour, depending on the check. Closing it clears that in-memory cache.</li>
      </ul>
    </section>

    <section>
      <h2 class="text-xl font-semibold text-fg mb-4">Third-party services</h2>
      <p class="text-fg-muted leading-relaxed mb-3">
        LDNS extracts the hostname from web addresses and discards paths, queries and credentials.
        Services receive the names or addresses needed for each check and can see your connection's
        IP address. The optional CertSpotter API key goes only to api.certspotter.com.
        Firefox discloses hostname lookups as browsing activity and asks before using a saved
        CertSpotter key. If you decline, scans continue without the key.
      </p>
      <p class="text-fg-muted leading-relaxed mb-3">
        Opening a report on ldns.com shares the hostname and any nondefault resolver with the site.
        The GitHub feedback link sends the browser and extension versions in the draft URL when
        opened. Posting an issue requires a separate action.
      </p>
      <div class="overflow-x-auto bg-surface-2 border border-line rounded-xl">
        <table class="w-full text-sm">
          <thead class="text-left text-fg-subtle border-b border-line">
            <tr>
              <th class="py-2 px-4 font-mono text-xs uppercase tracking-wider">Service</th>
              <th class="py-2 px-4 font-mono text-xs uppercase tracking-wider">Purpose</th>
              <th class="py-2 px-4 font-mono text-xs uppercase tracking-wider">Privacy policy</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr>
              <td class="py-2 px-4 text-fg">Cloudflare DNS</td>
              <td class="py-2 px-4 text-fg-muted">Default resolver, ASN queries and DNSSEC checks unless Google is selected for DNSSEC</td>
              <td class="py-2 px-4"><a href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noopener" class="text-primary-400 hover:underline">cloudflare.com/privacypolicy</a></td>
            </tr>
            <tr>
              <td class="py-2 px-4 text-fg">Google DNS</td>
              <td class="py-2 px-4 text-fg-muted">DNS queries when selected or in Compare mode</td>
              <td class="py-2 px-4"><a href="https://policies.google.com/privacy" target="_blank" rel="noopener" class="text-primary-400 hover:underline">policies.google.com/privacy</a></td>
            </tr>
            <tr>
              <td class="py-2 px-4 text-fg">DNS.SB</td>
              <td class="py-2 px-4 text-fg-muted">DNS queries when selected or in Compare mode</td>
              <td class="py-2 px-4"><a href="https://dns.sb/privacy/" target="_blank" rel="noopener" class="text-primary-400 hover:underline">dns.sb/privacy</a></td>
            </tr>
            <tr>
              <td class="py-2 px-4 text-fg">IANA and the domain registry</td>
              <td class="py-2 px-4 text-fg-muted">LDNS downloads the IANA directory and queries the registry for the root domain.</td>
              <td class="py-2 px-4 text-fg-muted">Varies by registry</td>
            </tr>
            <tr>
              <td class="py-2 px-4 text-fg">crt.sh</td>
              <td class="py-2 px-4 text-fg-muted">Subdomain scans and certificate checks when CAA records exist</td>
              <td class="py-2 px-4"><a href="https://crt.sh" target="_blank" rel="noopener" class="text-primary-400 hover:underline">crt.sh</a></td>
            </tr>
            <tr>
              <td class="py-2 px-4 text-fg">CertSpotter</td>
              <td class="py-2 px-4 text-fg-muted">Subdomain scans when crt.sh is slow or unavailable</td>
              <td class="py-2 px-4 text-fg-muted">SSLMate</td>
            </tr>
            <tr>
              <td class="py-2 px-4 text-fg">ipwho.is</td>
              <td class="py-2 px-4 text-fg-muted">Approximate location of the first public IP address for Server results</td>
              <td class="py-2 px-4 text-fg-muted">ipwho.is</td>
            </tr>
            <tr>
              <td class="py-2 px-4 text-fg">RIPEstat</td>
              <td class="py-2 px-4 text-fg-muted">Network prefix and origin ASN only when you request route validation</td>
              <td class="py-2 px-4 text-fg-muted">stat.ripe.net</td>
            </tr>
            <tr>
              <td class="py-2 px-4 text-fg">Team Cymru</td>
              <td class="py-2 px-4 text-fg-muted">IP-to-ASN mapping (via DNS, for the ASN/origin view)</td>
              <td class="py-2 px-4"><a href="https://www.team-cymru.com" target="_blank" rel="noopener" class="text-primary-400 hover:underline">team-cymru.com</a></td>
            </tr>
            <tr>
              <td class="py-2 px-4 text-fg">hstspreload.org</td>
              <td class="py-2 px-4 text-fg-muted">HSTS preload-list status</td>
              <td class="py-2 px-4"><a href="https://hstspreload.org" target="_blank" rel="noopener" class="text-primary-400 hover:underline">hstspreload.org</a></td>
            </tr>
            <tr>
              <td class="py-2 px-4 text-fg">The domain you look up</td>
              <td class="py-2 px-4 text-fg-muted">Server checks inspect headers and redirects, using HTTPS by default. The tab also checks security.txt and robots.txt.</td>
              <td class="py-2 px-4 text-fg-muted">Varies by site</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="text-fg-muted leading-relaxed mt-3">
        Compare mode queries all three resolvers. Reverse DNS, parent CAA and email checks including TLS-RPT use your selected resolver.
        SPF may reference additional domains and DMARC may check parent domains. LDNS report links open the website
        when you click them.
      </p>
    </section>

    <section>
      <h2 class="text-xl font-semibold text-fg mb-4">Permissions explained</h2>
      <div class="overflow-x-auto bg-surface-2 border border-line rounded-xl">
        <table class="w-full text-sm">
          <thead class="text-left text-fg-subtle border-b border-line">
            <tr>
              <th class="py-2 px-4 font-mono text-xs uppercase tracking-wider">Permission</th>
              <th class="py-2 px-4 font-mono text-xs uppercase tracking-wider">Why it is needed</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line">
            <tr>
              <td class="py-2 px-4 font-mono text-xs text-fg">activeTab</td>
              <td class="py-2 px-4 text-fg-muted">Read the current tab's URL to auto-populate the domain field</td>
            </tr>
            <tr>
              <td class="py-2 px-4 font-mono text-xs text-fg">storage</td>
              <td class="py-2 px-4 text-fg-muted">Save your preferences and recent searches locally</td>
            </tr>
            <tr>
              <td class="py-2 px-4 font-mono text-xs text-fg">sidePanel</td>
              <td class="py-2 px-4 text-fg-muted">Open LDNS in the browser side panel when you enable side-panel mode (Chrome)</td>
            </tr>
            <tr>
              <td class="py-2 px-4 font-mono text-xs text-fg">host_permissions</td>
              <td class="py-2 px-4 text-fg-muted">Fetch data from public services and inspect HTTP and HTTPS servers across domains. LDNS injects no scripts into the pages you visit.</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section>
      <h2 class="text-xl font-semibold text-fg mb-3">Data security</h2>
      <ul class="list-disc list-inside text-fg-muted space-y-1 leading-relaxed">
        <li>All DNS queries use encrypted DNS-over-HTTPS (DoH)</li>
        <li>Both manifests restrict scripts to packaged code and block embedded objects</li>
        <li>Preferences are stored locally using the browser's storage API</li>
      </ul>
    </section>

    <section>
      <h2 class="text-xl font-semibold text-fg mb-3">Your rights</h2>
      <ul class="list-disc list-inside text-fg-muted space-y-1 leading-relaxed mt-2">
        <li>Use Clear in Recent searches to remove the list and the saved session lookup</li>
        <li>Remove a CertSpotter key by clearing the field in Settings</li>
        <li>Uninstall the extension to remove all locally stored data</li>
        <li>Use the extension without any account or registration</li>
      </ul>
    </section>

    <section>
      <h2 class="text-xl font-semibold text-fg mb-3">Changes to this policy</h2>
      <p class="text-fg-muted leading-relaxed">This privacy policy may be updated from time to time. Any changes will be reflected in the "Last updated" date above.</p>
    </section>

    <section>
      <h2 class="text-xl font-semibold text-fg mb-3">Contact</h2>
      <p class="text-fg-muted leading-relaxed">For privacy concerns or questions, please visit <a href="/" class="text-primary-400 hover:underline">ldns.com</a>.</p>
    </section>

  </div>
</div>
