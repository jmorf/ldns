#!/usr/bin/env node

import { readFileSync, writeFileSync } from 'node:fs';

const file = name => new URL('../' + name, import.meta.url);
const pkg = JSON.parse(readFileSync(file('package.json'), 'utf8'));
const changelog = readFileSync(file('CHANGELOG.md'), 'utf8');
const latest = changelog.split(/^## /m)[1];
const notes = latest?.split('### Release notes')[1]?.split('###')[0].trim();
if (!latest?.startsWith(`[${pkg.version}]`) || !notes) {
  throw new Error(`Add a Release notes section for ${pkg.version} at the top of CHANGELOG.md`);
}

const description = `Check a DNS change without leaving the page. Open LDNS to look up the current hostname, or type a domain. Refresh to see which records changed. Compare Cloudflare, Google and DNS.SB side by side, including response times and any resolver errors.

DOMAIN TOOLS

• Follow aliases and inspect DNS records, TTLs, reverse DNS and certificate issuer policies.
• Check registration dates, registrar, domain status and DNSSEC using registry and resolver data.
• See where incoming mail goes. Review SPF, DMARC, DKIM, BIMI, MTA-STS and TLS reporting.
• Inspect redirects, response headers, advertised HTTP/3 support, server technology and approximate IP location.
• Find network operators and check route authorization with RPKI on request.
• Search public certificate logs for subdomains. Wildcard patterns appear separately.
• Copy results or download CSV, JSON and BIND zone snapshots. Keep the tools open in the side panel or sidebar.

PRIVACY

Opening LDNS looks up the active hostname or restores a recent lookup. While the panel follows the active tab, changing sites starts new lookups. Your browser sends hostnames and related addresses directly to DNS resolvers, public lookup services and the servers you inspect. These services can see your IP address. LDNS strips the page path and query from the address before a lookup.

Recent searches stay on this device and can be cleared. The extension has no analytics, advertising or account requirement. Route checks send the selected network prefix and origin ASN to RIPEstat. An optional CertSpotter key goes only to CertSpotter. Opening a full report on ldns.com shares the selected hostname and resolver choice with the website.

WHAT'S NEW IN ${pkg.version}

${notes.replace(/^- /gm, '• ')}

Privacy policy: https://ldns.com/extension/privacy
Source and support: https://github.com/jmorf/ldns
`;

writeFileSync(file('STORE_DESCRIPTION.txt'), description);
console.log(`Generated STORE_DESCRIPTION.txt for v${pkg.version} (${description.length} characters)`);
