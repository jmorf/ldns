# Security Policy

## Reporting a vulnerability

Please **do not open a public issue** for security vulnerabilities.

Report privately via [GitHub Security Advisories](https://github.com/jmorf/ldns/security/advisories/new), or contact [@jmorf on X](https://x.com/jmorf). I aim to acknowledge within 72 hours.

Please include: what the issue is, how to reproduce it, and what an attacker could achieve. If you have a suggested fix, even better.

## Scope

In scope: the browser extension (`ldns-ext/`), the shared core (`packages/core/`), the website (`ldns2/`), and the live ldns.com API endpoints.

Out of scope: vulnerabilities in the upstream services LDNS queries (Cloudflare DoH, Google DNS, DNS.SB, rdap.org, crt.sh, hstspreload.org, Team Cymru), and findings that require a compromised local machine or browser.

## Threat model notes for self-hosters

### Outbound requests

The server, headers and security routes accept public domains. Before connecting, LDNS checks both A and AAAA answers through Cloudflare DNS. A successful empty answer in one family is allowed when the other supplies a public address. Incomplete checks fail closed.

The server follows HTTP and HTTPS redirects manually. It checks each destination URL before fetching it and resolves each new hostname once per lookup. Redirects with credentials, nonstandard ports or private destinations are rejected. File existence checks stop at the first response. Public server results omit Set-Cookie headers and the query and fragment portions of traced URLs.

**Keep network egress restrictions in place.** A DNS check and the subsequent connection are separate operations. The application cannot pin the destination IP or prevent an address change between them. When self-hosting, isolate the Worker or use a firewall or proxy that blocks access to private networks and metadata services. See the [OWASP guidance on server-side requests](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html).

### Request and memory limits

The API checks origins and applies its per-IP, per-endpoint rate limit before reading the edge cache. Non-browser clients can omit Origin. A Firefox extension origin identifies the scheme and UUID format only. Neither proves the caller's identity.

The in-memory counter applies to one Worker isolate. It holds up to 50,000 active keys and rejects new keys when full until old windows expire. Use an edge rate-limiting rule or a shared counter for limits across isolates. Flags in both Wrangler configs enable cancellation when the client disconnects.

The shared client caps each decoded JSON response at 1 MiB, or 8 MiB for certificate data. A larger result can fail even for a legitimate large domain. WHOIS has a 256 KiB limit. These limits apply per response. Monitor memory and upstream errors under concurrent load.

### Extension permissions

Both extensions need access to HTTP and HTTPS sites to inspect server headers. LDNS runs lookup requests in the extension UI. Server-side egress controls apply to the website only. Opening a tab can contact third-party services directly. See [extension privacy details](ldns-ext/PRIVACY.md).

## Supported versions

Fixes land on the latest release. The extension auto-updates through the Chrome Web Store and addons.mozilla.org; older versions are not patched.
