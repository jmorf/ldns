# Privacy policy for LDNS DNS & Domain Tools

Updated December 20, 2026

LDNS runs in Chrome and Firefox. The extension has no lookup backend, analytics, advertising or account system. Your browser contacts DNS resolvers, public data services and the sites you ask it to inspect directly.

## When a lookup runs

Opening the popup starts a DNS lookup for the active HTTP or HTTPS tab when it has a supported domain. A manual lookup can be restored for five minutes if you return to the same domain or open the popup on a tab without a web domain. While the optional side panel follows your active tab, it looks up new hostnames using the selected tool and any enabled resolver comparison.

A lookup uses the hostname. LDNS discards the path, query string and credentials from a pasted web address or active tab URL. Services receive the names or addresses needed for each check and can see your connection's IP address.

## Services used

| Action | What the browser sends |
|--------|------------------------|
| DNS | Record queries to your selected resolver, Cloudflare DNS, Google Public DNS or DNS.SB. Compare mode queries all three. |
| IP details in DNS | Reverse DNS uses your chosen resolver. Public IP addresses are also checked with Team Cymru via Cloudflare DNS. |
| CAA check | When CAA records exist, LDNS requests certificate information from crt.sh for the selected hostname. A parent CAA check uses your selected resolver when you request it. |
| RDAP | LDNS downloads the public IANA directory and requests the root domain from its registry. DNSSEC checks use Google if selected, otherwise Cloudflare. |
| Email | Mail, SPF, DMARC, BIMI, MTA-STS, TLS-RPT and DKIM queries through your selected DNS resolver. SPF records can refer to additional domains. DMARC checks can query parent domains. |
| Server | HTTP requests to the target and its redirects to inspect headers. HTTPS is the default. LDNS sends the first public IP address to ipwho.is for an approximate location. The tab also checks security.txt, robots.txt and the domain's status on hstspreload.org. |
| Route validation | When you request an RPKI check, LDNS sends the network prefix and origin ASN to RIPEstat. |
| Subdomain scan | LDNS sends the root domain to crt.sh. If it is slow or unavailable, LDNS also queries api.certspotter.com. An optional CertSpotter API key goes only to that service. Firefox requests consent before using the key. If you decline, the scan continues without the key. |

RDAP, Email and Server lookups start when you open those tabs or request a full JSON export. Comparison and subdomain scans require separate actions. DNS records, zone files and JSON downloads are generated locally.

## What stays in the browser

- Local storage holds up to ten recent searches, your resolver, theme and display settings, the optional CertSpotter key, and counters for the review prompt.
- Browser session storage remembers the last lookup and the active tab's hostname for reopening the popup.
- Each popup or side panel reuses up to 128 results in memory. Reuse lasts up to one hour. The previous DNS answers for this lookup stay in memory for comparison on refresh. Closing that popup or side panel clears its in-memory cache.

In private browsing, LDNS skips recent searches, saved session lookups and review counters. Direct lookup requests still run.

Use **Clear** in Recent searches to remove the list and the saved session lookup. Remove a CertSpotter key by clearing the field in Settings. Uninstalling the extension removes its stored preferences.

## Browser permissions

| Permission | Purpose |
|------------|---------|
| `activeTab` | Read the active tab's URL for the initial lookup. |
| `storage` | Save settings, recent searches and session data. |
| `sidePanel` | Open LDNS in the Chrome side panel. Firefox provides a sidebar. |
| HTTP and HTTPS host permissions | Fetch public data and inspect web servers across domains. The extension injects no scripts into the pages you visit. |

LDNS uses DNS over HTTPS. Both manifests restrict scripts to packaged code and block embedded objects. Firefox discloses hostname lookups as browsing activity and the optional CertSpotter key as authentication information.

## Links you open

Opening a report on ldns.com shares the hostname and any nondefault resolver with the site. Opening the GitHub feedback link sends the browser and extension versions in the draft URL. Posting an issue requires a separate action.

## Contact

For privacy questions, visit [ldns.com](https://ldns.com).
