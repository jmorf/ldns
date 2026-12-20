/** Labels for display in internal links */
export const PAGE_LABELS: Record<string, { label: string; shortDescription: string }> = {
    mx: { label: 'MX Lookup', shortDescription: 'Mail servers & email delivery' },
    ns: { label: 'NS Lookup', shortDescription: 'DNS hosting & delegation' },
    a: { label: 'A Record Lookup', shortDescription: 'IPv4 addresses' },
    aaaa: { label: 'AAAA Records', shortDescription: 'IPv6 addresses' },
    cname: { label: 'CNAME Records', shortDescription: 'Canonical aliases' },
    caa: { label: 'CAA Records', shortDescription: 'Certificate authority restrictions' },
    soa: { label: 'SOA Record', shortDescription: 'Start of Authority' },
    txt: { label: 'TXT Record Lookup', shortDescription: 'SPF, verification & more' },
    spf: { label: 'SPF Record Checker', shortDescription: 'Email sender authorization' },
    dmarc: { label: 'DMARC Checker', shortDescription: 'Email authentication policy' },
    dkim: { label: 'DKIM Selectors', shortDescription: '22-selector probe' },
    whois: { label: 'WHOIS Lookup', shortDescription: 'Registration & ownership info' },
    ip: { label: 'IP Lookup', shortDescription: 'IPv4 & IPv6 addresses' },
    asn: { label: 'ASN / Origin', shortDescription: 'AS number, name, country' },
    geo: { label: 'IP Geolocation', shortDescription: 'Country, region, ISP' },
    rdap: { label: 'RDAP Lookup', shortDescription: 'Full registration data via RDAP' },
    propagation: { label: 'Propagation Check', shortDescription: 'Compare DNS across providers' },
    'reverse-dns': { label: 'Reverse DNS', shortDescription: 'PTR record lookup' },
    subdomains: { label: 'Subdomain Discovery', shortDescription: 'CT log subdomain scanner' },
    headers: { label: 'HTTP Headers', shortDescription: 'Response headers, server-side' },
    'security-headers': { label: 'Security Headers', shortDescription: 'HSTS, CSP, X-Frame-Options audit' },
    tls: { label: 'TLS Certificate', shortDescription: 'Cert details from CT logs' },
    server: { label: 'Server Information', shortDescription: 'Headers, redirects, tech stack' },
    security: { label: 'Security Analysis', shortDescription: 'Overall grade + audit' }
};

/** Existing tool pages (for cross-linking from SEO pages) */
export const EXISTING_PAGES: Record<string, { label: string; shortDescription: string; landingDescription: string; path: string }> = {
    dns: {
        label: 'DNS Lookup',
        shortDescription: 'Complete DNS record lookup',
        landingDescription: 'Free DNS lookup tool: check A, AAAA, MX, NS, TXT, CNAME, SOA, and all DNS record types for any domain. Instant, comprehensive results.',
        path: '',
    },
    email: {
        label: 'Email Security Checker',
        shortDescription: 'Full email security analysis',
        landingDescription: 'Free email security checker: analyze SPF, DMARC, MTA-STS, BIMI, and MX records to assess email authentication and deliverability for any domain.',
        path: '/email',
    },
};

export const ALL_PAGE_SLUGS = Object.keys(PAGE_LABELS);
