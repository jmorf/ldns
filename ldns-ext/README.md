# LDNS - DNS & Domain Tools

A fast, privacy-focused Chrome & Firefox extension for DNS records, WHOIS/RDAP data, email security analysis, server information, and subdomain discovery.

## Core Features

| Feature | Description |
|---------|-------------|
| **DNS Records** | A, AAAA, MX, TXT, NS, SOA, CAA and observed CNAME chains via encrypted DoH |
| **DNS Propagation** | Compare records across Cloudflare, Google, and DNS.SB |
| **Reverse DNS** | Auto PTR lookups for A and AAAA records (IPv4 + IPv6) |
| **ASN / Origin** | Team Cymru origin ASNs and optional RIPEstat route validation |
| **WHOIS/RDAP** | Registration, expiry, DNSSEC, domain age countdown |
| **Email Security** | SPF, DMARC, BIMI, MTA-STS, TLS-RPT, **DKIM** with provider detection |
| **Server Info** | Headers, redirects, response time, tech detection, **security headers**, **HTTP/3** |
| **Subdomains** | Scan Certificate Transparency logs for subdomains |
| **Privacy First** | No accounts, no tracking, all queries direct to public services |

## Features

### DNS Records
- Query A, AAAA, MX, TXT, NS, SOA, CAA records
- Refresh compares against the last successful answers in memory. Failed record types never count as deletions.
- Multiple DNS-over-HTTPS providers (Cloudflare, Google, DNS.SB)
- Filter by record type with one-click copy
- **DNS Propagation Comparison**: Toggle to compare results across all 3 providers with mismatch highlighting and per-provider latency
- **Reverse DNS (PTR)**: Auto-lookup PTR records (IPv4 + IPv6) shown inline below A/AAAA records
- **IP-to-ASN**: Origin AS number, name and country shown inline (Team Cymru, no API key)

### WHOIS/RDAP
- Domain registration details, registrar, nameservers
- Creation, update, and expiration dates
- DNSSEC status, DS records and key tag
- **Domain Age & Expiry Countdown**: Color-coded banner (green >90d, yellow 30-90d, red <30d)

### Email Security
- Mail delivery targets, Null MX and provider hints
- SPF record parsing and validation
- Published and inherited DMARC policies, including testing mode
- TLS-RPT, BIMI and MTA-STS records
- DKIM checks 22 common selectors and separates published, revoked and invalid keys

### Server Info
- HTTP response headers and server software detection
- Response time measurement and redirect chain tracing
- Cache information and IP address display
- **Technology Stack Detection**: CDNs, frameworks, platforms, hosting
- **Security Headers Audit**: HSTS, CSP, X-Content-Type-Options, X-Frame-Options, Referrer-Policy, Permissions-Policy
- **HTTP/3 detection** via Alt-Svc header
- **HSTS preload status** check
- **security.txt and robots.txt** indicators

### Subdomain Discovery
- Certificate names from crt.sh or CertSpotter, with wildcard patterns listed separately
- Deduplicated, sorted results with copy buttons
- Live filter input
- CSV export

### User Experience
- Auto-lookup current tab's domain
- Recent searches (last 10)
- Dark/Light theme toggle
- Refresh button on every tab
- JSON export of full lookup
- Quick-action chips: hand off to the detailed report pages on ldns.com
- Settings panel for UI preferences

## Installation

### From Chrome Web Store
The extension is published as "LDNS - DNS & Domain Tools". Visit [ldns.com/extension](https://ldns.com/extension) for the live link.

### From Firefox Add-ons (AMO)
Available on [addons.mozilla.org](https://addons.mozilla.org), search for "LDNS".

### From Source (Developer Mode)
1. Clone this repository
2. Run `npm ci` **from the repository root** (the extension depends on the `@ldns/core` workspace package)
3. Run `npm run build` in `ldns-ext/`
4. Open `chrome://extensions` in Chrome
5. Enable "Developer mode"
6. Click "Load unpacked" and select the `ldns-ext/dist` folder

## Privacy

LDNS is designed with privacy in mind:
- No analytics, telemetry, or accounts
- DNS, RDAP and CT-log queries go directly to public services
- The extension has no lookup backend. Opening a report on ldns.com sends the selected hostname and any nondefault resolver to the website.
- All preferences and recent searches stay in your local browser storage
- See [PRIVACY.md](PRIVACY.md) for full details

## Permissions

| Permission | Purpose |
|------------|---------|
| `activeTab` | Read current tab URL for auto-lookup |
| `storage` | Save preferences locally |
| `host_permissions` | Query DNS providers, fetch server info, CT logs |
| `sidePanel` | Open the optional Chrome side panel |
| Firefox data permissions | Disclose hostname lookups and request separate consent for a saved CertSpotter key |

## Development

Run these commands from the repository root.

```sh
npm ci
npm run dev -w ldns-ext
npm run check -w ldns-ext
npm test -w ldns-ext
npm test -w @ldns/core
npm run build -w ldns-ext
npm run build:firefox -w ldns-ext
```

## Packaging

Run `npm run package:release -w ldns-ext` from the repository root to regenerate the store text, both browser ZIPs and the reviewer source ZIP. See [store submission notes](SUBMISSION.md) and [reviewer build instructions](SOURCE_BUILD_INSTRUCTIONS.md).

## Tech Stack

- Svelte 5
- TypeScript (strict)
- Tailwind CSS v4
- Vite
- Chrome Extension Manifest V3

## License

The code is licensed under the [MIT License](LICENSE): use it, fork it, learn from it.

**Brand exception:** the LDNS name, wordmark, and the extension icons in `public/icons/` are **not** MIT-licensed: all rights reserved, see [LICENSE-BRAND](../LICENSE-BRAND). Forks are welcome, but they must ship under their own name and icons; publishing a fork to an extension store as "LDNS" or with the LDNS icons is not permitted. Referring to LDNS factually ("a fork of LDNS") is of course fine.

## Links

- Website: [ldns.com](https://ldns.com)
- Privacy: [ldns.com/extension/privacy](https://ldns.com/extension/privacy)
- Source & issues: [github.com/jmorf/ldns](https://github.com/jmorf/ldns) or [@jmorf on X](https://x.com/jmorf)
