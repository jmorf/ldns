/**
 * SEO Page Configuration Module
 *
 * Central registry of all programmatic SEO page configs.
 * Each config defines titles, descriptions, educational content, FAQ templates,
 * and internal linking for a specific /{domain}/{page} route.
 *
 * All text-generating properties are functions that take the domain name,
 * so every page renders domain-specific content for SEO.
 */

export interface SEOPageConfig {
    slug: string;
    recordType?: string;
    title: (domain: string) => string;
    description: (domain: string) => string;
    h1: (domain: string) => string;
    intro: (domain: string) => string;
    /** SEO-optimized meta description for the /tools/{slug} landing page (no domain references) */
    landingDescription: string;
    sections: (domain: string) => Array<{
        heading: string;
        paragraphs: string[];
    }>;
    /** Generic educational sections for tool landing pages (no domain references) */
    genericSections: Array<{
        heading: string;
        paragraphs: string[];
    }>;
    /** FAQ items for tool landing pages (rendered as accordion + JSON-LD) */
    genericFaqs?: Array<{
        question: string;
        answer: string;
    }>;
    relatedPages: string[];
    dataSource: 'dns' | 'rdap' | 'email' | 'server' | 'security';
}

// ─── Record-Type Pages ─────────────────────────────────────────────

export const MX_PAGE: SEOPageConfig = {
    slug: 'mx',
    recordType: 'MX',
    title: (d) => `${d} MX Lookup: Mail Server Records`,
    description: (d) => `Look up published MX records and delivery priorities for ${d}.`,
    h1: (d) => `${d} MX Lookup`,
    intro: (d) => `Check which mail exchangers ${d} publishes and in what order senders should try them.`,
    landingDescription: 'Look up mail exchangers, priorities and TTL values for any domain.',
    sections: (d) => [
        {
            heading: `What Are ${d}'s MX Records?`,
            paragraphs: [
                `MX records for ${d} specify which mail servers are responsible for accepting email messages sent to @${d} addresses. Each MX record contains a priority number and a mail server hostname. The priority determines which server is tried first: lower numbers indicate higher priority.`,
                `Senders try lower priority numbers first. Higher numbers identify fallback targets.`,
                `MX hostnames can suggest which provider receives mail. An inbound gateway may forward mail to a different service.`,
            ],
        },
        {
            heading: 'How MX Priority Works',
            paragraphs: [
                `For priorities 10 and 20, senders try the target with priority 10 first.`,
                `Senders may choose among equal-priority targets. Traffic distribution can vary.`,
                `A single target can resolve to multiple addresses. The number of MX records alone cannot show redundancy.`,
            ],
        },
        {
            heading: `How to Identify ${d}'s Email Provider`,
            paragraphs: [
                `MX hostnames suggest which email service ${d} uses. Google Workspace uses servers like aspmx.l.google.com, Microsoft 365 uses *.mail.protection.outlook.com, Amazon SES uses inbound-smtp.*.amazonaws.com, and Zoho Mail uses mx.zoho.com.`,
                `Compare these records with the hostnames supplied by your mail provider.`,
            ],
        },
        {
            heading: `MX Lookup for ${d}`,
            paragraphs: [
                `This MX lookup tool automatically queries DNS for ${d}'s current MX records and displays them with their priority values. You can also look up MX records using command-line tools: "dig ${d} MX" on Linux/macOS or "nslookup -type=mx ${d}" on Windows.`,
                `MX records can change when a domain switches email providers or updates its mail infrastructure. If you're troubleshooting email delivery to ${d}, run a fresh MX lookup rather than relying on cached information.`,
            ],
        },
        {
            heading: 'Frequently Asked Questions',
            paragraphs: [
                `Which mail server is preferred? Senders try the lowest priority number first.`,
                `Does a published MX prove delivery works? This tool only reads DNS. It does not connect to the mail servers.`,
                `Does ${d} use Google Workspace or Microsoft 365?, Check ${d}'s MX record hostnames. Google Workspace domains point to servers ending in google.com or googlemail.com, while Microsoft 365 domains point to *.mail.protection.outlook.com.`,
                `Why is email to ${d} bouncing? Check for a null MX, incorrect targets or a server that declines the recipient.`,
            ],
        },
    ],
    genericSections: [
        {
            heading: 'What Are MX Records?',
            paragraphs: [
                'MX (Mail Exchange) records are DNS records that specify which mail servers are responsible for accepting email for a domain. Each MX record contains a priority value and a mail server hostname.',
                'When an email is sent to an address at a domain, the sending server queries DNS for that domain\'s MX records and attempts delivery to the server with the lowest priority number first. If that server is unavailable, it falls back to higher-numbered servers.',
            ],
        },
        {
            heading: 'How MX Priority Works',
            paragraphs: [
                'For priorities 10 and 20, senders try the target with priority 10 first.',
                'Senders may choose among equal-priority targets. Traffic distribution can vary.',
            ],
        },
        {
            heading: 'Identifying Email Providers from MX Records',
            paragraphs: [
                'MX hostnames suggest which email service a domain uses. Google Workspace uses aspmx.l.google.com, Microsoft 365 uses *.mail.protection.outlook.com, Amazon SES uses inbound-smtp.*.amazonaws.com, and Zoho Mail uses mx.zoho.com.',
                'This information is useful for IT administrators, security researchers, and anyone who needs to understand a domain\'s email infrastructure.',
            ],
        },
        {
            heading: 'Run a Free MX Lookup',
            paragraphs: [
                'Enter a domain to see MX records with their priority and TTL. The lookup does not test server reachability.',
                'Need more than MX? After running your lookup, explore related tools like the SPF Record Checker to verify email sender authorization, the DMARC Checker for authentication policy analysis, or the full Email Security Checker for a comprehensive audit.',
            ],
        },
    ],
    genericFaqs: [
        {
            question: 'What is an MX record and why do I need it?',
            answer: 'An MX record directs incoming mail to a hostname. The special value "0 ." declares that a domain accepts no mail.',
        },
        {
            question: 'How many MX records can a domain have?',
            answer: 'A domain can have as many MX records as needed, though most domains use between 2 and 5. Multiple MX records provide redundancy. If the primary server is unavailable, email is routed to backup servers based on priority values. Lower priority numbers indicate preferred servers.',
        },
        {
            question: 'How do I know if my MX records are set up correctly?',
            answer: 'Check that the published targets match your provider’s hostnames and priorities. DNS alone cannot confirm that a server accepts mail.',
        },
        {
            question: 'What happens if I don\'t have MX records?',
            answer: 'If the name exists without MX records, senders may try its A or AAAA addresses directly. A null MX explicitly declines mail.',
        },
        {
            question: 'How long does it take for MX record changes to take effect?',
            answer: 'MX record changes propagate based on the TTL (Time To Live) value set on the record. Most DNS providers set TTLs between 300 seconds (5 minutes) and 86400 seconds (24 hours). Resolvers can keep their old answers until the previous TTL expires.',
        },
    ],
    relatedPages: ['ns', 'txt', 'spf', 'dmarc', 'a'],
    dataSource: 'dns',
};

export const NS_PAGE: SEOPageConfig = {
    slug: 'ns',
    recordType: 'NS',
    title: (d) => `${d} NS Lookup: Nameserver Records`,
    description: (d) => `Look up nameserver records and remaining TTLs for ${d}. Check a change to your DNS delegation.`,
    h1: (d) => `${d} NS Lookup`,
    intro: (d) => `Look up nameserver records at ${d}. A host inside a zone can use the parent zone’s nameservers without having its own NS records.`,
    landingDescription: 'Find nameserver records for a domain and learn how DNS delegation works.',
    sections: (d) => [
        {
            heading: `Where to look for NS records`,
            paragraphs: [
                `An NS record names a server responsible for a DNS zone. If ${d} is a host inside a larger zone, try an NS lookup for its parent name as well.`,
            ],
        },
        {
            heading: 'How DNS delegation works',
            paragraphs: [
                `A parent zone delegates responsibility for a child zone by publishing NS records. The child zone publishes its own NS records. A recursive lookup for ${d} alone cannot establish whether both sets agree.`,
                `To check a recent change, compare the answer with the delegation configured at the registrar or parent DNS provider. A resolver can keep its previous answer until the cached TTL expires.`,
            ],
        },
        {
            heading: `Who hosts DNS for ${d}?`,
            paragraphs: [
                `Nameserver hostnames can suggest the DNS provider. Some providers allow custom nameservers. The number of names alone cannot tell you how many networks or machines serve ${d}.`,
            ],
        },
    ],
    genericSections: [
        {
            heading: 'What Are Nameservers?',
            paragraphs: [
                'NS (Name Server) records identify the DNS servers that hold the authoritative DNS zone for a domain. When a recursive resolver needs to look up any record (whether an IP address, mail server, or TXT record), it contacts these nameservers for the definitive answer.',
                'Every domain must have at least two nameservers for redundancy. Most DNS providers assign multiple nameservers across different networks and geographic locations to ensure availability.',
            ],
        },
        {
            heading: 'How DNS Delegation Works',
            paragraphs: [
                'NS records create the hierarchical delegation chain that makes DNS work. Root servers delegate to TLD servers (e.g., .com), which delegate to a domain\'s authoritative nameservers. Each level points to the next, enabling any device on the internet to resolve domain names.',
                'Nameserver changes are made at the domain registrar and can take up to 48 hours to fully propagate due to DNS caching throughout the resolver chain.',
            ],
        },
        {
            heading: 'Identifying DNS Providers',
            paragraphs: [
                'You can identify a domain\'s DNS provider from its nameserver hostnames. Cloudflare uses *.ns.cloudflare.com, AWS Route 53 uses *.awsdns-*.com, Google Cloud DNS uses ns-cloud-*.googledomains.com, and DigitalOcean uses ns*.digitalocean.com.',
                'Enterprise DNS providers offer features like DDoS protection, anycast routing, and sub-second propagation for improved reliability and performance.',
            ],
        },
        {
            heading: 'Run a Free NS Lookup',
            paragraphs: [
                'Enter a domain to see the nameservers and TTL values returned by a public resolver.',
                'Want to dig deeper? Use the A Record Lookup to see where the domain\'s website is hosted, or try the WHOIS Lookup to view full registration details including registrar and expiration date.',
            ],
        },
    ],
    genericFaqs: [
        {
            question: 'What are nameserver (NS) records and what do they do?',
            answer: 'NS records identify the authoritative DNS servers for a domain. These servers hold the master copy of all DNS records for the domain and respond to queries from recursive resolvers. Hosts inside a zone often share the nameservers of the parent zone.',
        },
        {
            question: 'How many nameservers should my domain have?',
            answer: 'Every domain should have at least two nameservers for redundancy, and most DNS providers assign between 2 and 4. Having nameservers on separate networks and in different geographic locations ensures your domain remains resolvable even if one nameserver or network experiences an outage.',
        },
        {
            question: 'What\'s the difference between authoritative and recursive nameservers?',
            answer: 'Authoritative nameservers hold the actual DNS records for a domain and provide definitive answers to queries. Recursive nameservers (like 8.8.8.8 or 1.1.1.1) are used by end users. They don\'t hold records themselves but query authoritative servers on behalf of clients, caching responses to improve performance.',
        },
        {
            question: 'How do I change my domain\'s nameservers?',
            answer: 'Nameserver changes are made through your domain registrar\'s control panel, not your DNS hosting provider. Log into your registrar account, locate the nameserver or DNS settings for your domain, and replace the current nameservers with the ones provided by your new DNS host. Changes can take up to 48 hours to fully propagate.',
        },
        {
            question: 'What happens if my nameservers are down?',
            answer: 'If all nameservers for your domain are unreachable, DNS resolvers cannot look up any records for your domain. This means your website will be inaccessible, email delivery will fail, and all services depending on DNS will stop working. Cached records may continue to work for some users until their TTL expires, but new queries will fail.',
        },
    ],
    relatedPages: ['a', 'mx', 'txt', 'whois', 'ip'],
    dataSource: 'dns',
};

export const A_PAGE: SEOPageConfig = {
    slug: 'a',
    recordType: 'A',
    title: (d) => `${d} A Record Lookup: IPv4 Addresses`,
    description: (d) => `A record lookup for ${d}. Find the IPv4 addresses that ${d} resolves to and understand its hosting configuration.`,
    h1: (d) => `${d} A Record Lookup`,
    intro: (d) => `Check which IPv4 addresses a public resolver returns for ${d}. A CNAME record shows when the lookup follows an alias.`,
    landingDescription: 'Look up IPv4 addresses and time to live (TTL) values for a domain.',
    sections: (d) => [
        {
            heading: `What Is ${d}'s IP Address?`,
            paragraphs: [
                `An A record maps a name to a 32-bit IPv4 address. If ${d} is an alias, the address can belong to the target name.`,
                `A single address can serve many machines behind a load balancer. Multiple addresses can belong to one machine. The record count alone cannot tell you how many servers handle requests for ${d}.`,
                `${d}'s A records are the current IPv4 addresses that the domain resolves to. These can change if ${d} switches hosting providers, adds a CDN, or updates its server infrastructure.`,
            ],
        },
        {
            heading: 'What Are A Records?',
            paragraphs: [
                `A records are the most fundamental DNS record type. They provide the direct mapping between a human-readable domain name like ${d} and the machine-readable IPv4 address that computers use to route network traffic. A browser can also reach ${d} over IPv6 if it has an AAAA record and an IPv6 connection.`,
                `Each A record has a TTL (Time To Live) value that tells DNS resolvers how long to cache the result. A short TTL means changes propagate quickly but generate more DNS queries. A long TTL reduces DNS traffic but means changes take longer to take effect. ${d}'s A records each carry their own TTL value.`,
            ],
        },
        {
            heading: 'A Records vs AAAA Records',
            paragraphs: [
                `A records hold IPv4 addresses (32-bit, e.g., 192.0.2.1), while AAAA records hold IPv6 addresses (128-bit, e.g., 2001:db8::1). Both serve the same purpose (mapping ${d} to an IP address), but for different versions of the Internet Protocol.`,
                `IPv4 addresses are limited to about 4.3 billion unique addresses, which have been fully allocated. IPv6 provides a vastly larger address space. Modern domains like ${d} ideally support both protocols. Check ${d}'s IP address page to see if it has IPv6 support.`,
            ],
        },
        {
            heading: 'Why answers can differ',
            paragraphs: [
                `A content delivery network can return different addresses for ${d} based on the resolver’s location. Clients can also choose different addresses from the same answer.`,
                `To check a recent change, compare the addresses with your DNS configuration. A resolver can show a cached address until its TTL expires.`,
            ],
        },
    ],
    genericSections: [
        {
            heading: 'What Are A Records?',
            paragraphs: [
                'An A (Address) record maps a domain name to a 32-bit IPv4 address. When you type a domain into your browser, a DNS lookup retrieves its A records. The IP addresses your browser connects to in order to load the website.',
                'A records are the most fundamental DNS record type. Without them, browsers would have no way to find the server hosting a website. Each A record also has a TTL (Time To Live) value that controls how long resolvers cache the result.',
            ],
        },
        {
            heading: 'A Records vs AAAA Records',
            paragraphs: [
                'A records hold IPv4 addresses (32-bit, e.g., 192.0.2.1), while AAAA records hold IPv6 addresses (128-bit, e.g., 2001:db8::1). Both serve the same purpose (mapping a domain to an IP address), but for different versions of the Internet Protocol.',
                'IPv4 addresses are limited to about 4.3 billion unique addresses, which have been fully allocated. IPv6 provides a vastly larger address space. Modern domains ideally support both protocols for maximum accessibility.',
            ],
        },
        {
            heading: 'Multiple A Records and Load Balancing',
            paragraphs: [
                'When a domain has multiple A records, DNS resolvers typically return them in rotating order (round-robin), distributing traffic across several servers. CDN providers like Cloudflare, Fastly, and AWS CloudFront use this technique extensively.',
                'Some domains also use GeoDNS or anycast routing, where A records return different IP addresses depending on the geographic location of the resolver, ensuring visitors connect to the nearest server.',
            ],
        },
        {
            heading: 'Run a Free A Record Lookup',
            paragraphs: [
                'Enter a domain to see IPv4 addresses and TTL values from a public resolver.',
                'For a complete picture, use the IP Lookup tool to see both IPv4 and IPv6 addresses, or try the NS Lookup to find the domain\'s authoritative nameservers and DNS hosting provider.',
            ],
        },
    ],
    genericFaqs: [
        {
            question: 'What is an A record and what does it do?',
            answer: 'An A (Address) record is the most fundamental DNS record type. It maps a domain name to a 32-bit IPv4 address, which is the numerical address computers use to communicate over the internet. When you type a domain name into your browser, the browser performs a DNS lookup for the A record to find the server\'s IP address and connect to it.',
        },
        {
            question: 'Why would I have multiple A records for one domain?',
            answer: 'Multiple A records give clients a choice of IPv4 addresses. They may help with traffic distribution. DNS alone cannot confirm that the addresses are reachable or guarantee failover.',
        },
        {
            question: 'What\'s the difference between A records and AAAA records?',
            answer: 'A records map domains to IPv4 addresses (32-bit, like 192.0.2.1), while AAAA records map to IPv6 addresses (128-bit, like 2001:db8::1). IPv4 has roughly 4.3 billion possible addresses and is fully allocated, while IPv6 has a virtually unlimited address space. Modern domains should ideally have both record types.',
        },
        {
            question: 'Can subdomains have different A records than the main domain?',
            answer: 'Yes, subdomains can point to completely different IP addresses than the main domain. For example, www.example.com might point to a CDN server while api.example.com points to an application server and mail.example.com points to a mail server. Each subdomain\'s A record is independently configurable in your DNS settings.',
        },
        {
            question: 'What should I do if my A record points to the wrong IP address?',
            answer: 'Log into your DNS provider\'s control panel and update the A record with the correct IP address. After saving, the change will propagate based on the record\'s TTL value. If you need the change to take effect quickly, consider lowering the TTL before making the change. You can use this A record lookup tool to verify the update has propagated.',
        },
    ],
    relatedPages: ['ip', 'ns', 'mx', 'txt', 'whois'],
    dataSource: 'dns',
};

export const TXT_PAGE: SEOPageConfig = {
    slug: 'txt',
    recordType: 'TXT',
    title: (d) => `${d} TXT Record Lookup: DNS Text Records`,
    description: (d) => `Inspect TXT records at ${d}, including SPF policies and verification tokens.`,
    h1: (d) => `${d} TXT Record Lookup`,
    intro: (d) => `This lookup checks TXT records at ${d} only. Use the DMARC and DKIM tools to check the separate names used by those policies.`,
    landingDescription: 'Look up TXT records at a specific name, including SPF policies and domain verification tokens.',
    sections: (d) => [
        {
            heading: `What Are ${d}'s TXT Records?`,
            paragraphs: [
                `TXT (Text) records for ${d} contain text strings published in DNS. While originally designed for human-readable notes, TXT records are now primarily used for machine-readable data like email authentication policies and domain verification tokens.`,
                `${d}'s TXT records reveal important information about the domain's email security configuration, which services have verified ownership of ${d}, and any other text-based DNS data the domain administrators have published.`,
                `Each TXT record can hold up to 255 characters per string, though a single record can contain multiple strings concatenated together. Large records like DKIM keys often use this multi-string format.`,
            ],
        },
        {
            heading: 'Common TXT Record Types',
            paragraphs: [
                `SPF (Sender Policy Framework) records start with "v=spf1" and specify which servers are authorized to send email on behalf of ${d}. These are critical for preventing email spoofing and improving deliverability.`,
                `DKIM (DomainKeys Identified Mail) public keys are stored as TXT records under selector subdomains (e.g., selector._domainkey.${d}). DMARC policies are published at _dmarc.${d} and control how receiving servers handle unauthenticated email.`,
                `Domain verification records are used by services like Google ("google-site-verification=..."), Microsoft ("MS=..."), Facebook ("facebook-domain-verification=..."), and Apple ("apple-domain-verification=...") to confirm that ${d}'s owner has authorized the service.`,
            ],
        },
        {
            heading: `Understanding ${d}'s TXT Records`,
            paragraphs: [
                `TXT records may appear cryptic at first, but most follow standard formats. Look for known prefixes to identify the type: "v=spf1" for SPF, "v=DMARC1" for DMARC, "v=DKIM1" for DKIM keys, and service-specific verification strings.`,
                `If ${d} has an SPF record, it defines which IP addresses and services are allowed to send email as ${d}. The presence of DMARC and DKIM records indicates stronger email authentication. Verification records confirm that ${d} is linked to specific third-party services.`,
            ],
        },
        {
            heading: `TXT Record Lookup for ${d}`,
            paragraphs: [
                `This TXT record lookup tool automatically queries DNS for all TXT records published at ${d}. You can also use command-line tools: "dig ${d} TXT" on Linux/macOS or "nslookup -type=txt ${d}" on Windows.`,
                `Note that some TXT records exist on subdomains rather than the root domain. DKIM keys, for example, are at selector._domainkey.${d}. DMARC policies are at _dmarc.${d}. Use the dedicated SPF and DMARC pages for deeper analysis of those specific records.`,
            ],
        },
        {
            heading: 'Frequently Asked Questions',
            paragraphs: [
                `Does ${d} have SPF?, Look for a TXT record starting with "v=spf1" among ${d}'s TXT records. If present, ${d} has SPF configured to control which servers can send email on its behalf.`,
                `What TXT records does ${d} have?, ${d}'s TXT records are categorized by type (SPF, DMARC, DKIM, verification, or generic TXT).`,
                `What are TXT records used for?: TXT records serve multiple purposes: email authentication (SPF, DKIM, DMARC), domain ownership verification for services like Google and Microsoft, and storing arbitrary configuration data.`,
                `How do I add a TXT record to my domain?, TXT records are added through your DNS provider's control panel. Log into your DNS hosting dashboard, add a new TXT record with the required value, and save. Changes typically propagate within minutes to hours.`,
            ],
        },
    ],
    genericSections: [
        {
            heading: 'What Are TXT Records?',
            paragraphs: [
                'TXT (Text) records store text strings in DNS. Originally designed for human-readable notes, they are now primarily used for machine-readable data like email authentication policies (SPF, DKIM, DMARC) and domain ownership verification tokens.',
                'Each TXT record can hold up to 255 characters per string, though a single record can contain multiple strings concatenated together. Large records like DKIM keys often use this multi-string format.',
            ],
        },
        {
            heading: 'Common TXT Record Types',
            paragraphs: [
                'SPF (Sender Policy Framework) records start with "v=spf1" and specify which servers are authorized to send email for a domain. DKIM public keys are stored as TXT records under selector subdomains. DMARC policies are published at _dmarc subdomains.',
                'Domain verification records are used by services like Google ("google-site-verification=..."), Microsoft ("MS=..."), Facebook ("facebook-domain-verification=..."), and Apple ("apple-domain-verification=...") to confirm domain ownership.',
            ],
        },
        {
            heading: 'Reading TXT Records',
            paragraphs: [
                'TXT records may appear cryptic at first, but most follow standard formats. Look for known prefixes to identify the type: "v=spf1" for SPF, "v=DMARC1" for DMARC, "v=DKIM1" for DKIM keys, and service-specific verification strings.',
                'You can look up TXT records using command-line tools: "dig example.com TXT" on Linux/macOS or "nslookup -type=txt example.com" on Windows. Some TXT records exist on subdomains rather than the root domain.',
            ],
        },
        {
            heading: 'Run a Free TXT Record Lookup',
            paragraphs: [
                'Enter any domain above to view all its TXT records instantly. This tool automatically categorizes records by type (SPF, DKIM, DMARC, verification tokens, and general-purpose entries), making it easy to audit a domain\'s DNS text configuration.',
                'For deeper email security analysis, use the SPF Record Checker to parse SPF mechanisms, the DMARC Checker to evaluate authentication policy, or the Email Security Checker for a comprehensive overview of all email-related DNS records.',
            ],
        },
    ],
    genericFaqs: [
        {
            question: 'What is a TXT record and what is it used for?',
            answer: 'A TXT (Text) record stores arbitrary text data in DNS. While originally intended for human-readable notes, TXT records are now primarily used for machine-readable purposes: email authentication (SPF, DKIM, DMARC), domain ownership verification for services like Google and Microsoft, and application-specific configuration data.',
        },
        {
            question: 'What is the character limit for TXT records?',
            answer: 'A single TXT record string can hold up to 255 characters, but a TXT record can contain multiple strings that are concatenated together, allowing records well over 255 characters. DNS protocol limits the total size of all records for a name to about 65,535 bytes. In practice, most DNS providers support TXT records up to several thousand characters.',
        },
        {
            question: 'Can a domain have multiple TXT records?',
            answer: 'Yes, a domain can have many TXT records. It is common to have separate TXT records for SPF, domain verification tokens from multiple services (Google, Microsoft, Facebook), and other purposes. However, a domain should have only one SPF record: having multiple SPF records causes authentication failures.',
        },
        {
            question: 'What are SPF, DKIM, and DMARC TXT records?',
            answer: 'SPF checks the sending server against the envelope sender domain. DKIM uses public keys to verify message signatures. DMARC passes when at least one of these checks passes with a domain aligned to the visible From address.',
        },
        {
            question: 'How do I add or modify a TXT record?',
            answer: 'TXT records are managed through your DNS provider\'s control panel. Create a new TXT record, set the host/name field (use @ for the root domain or a subdomain name), and enter the text value. Changes typically propagate within minutes to hours depending on the TTL. Always verify new records using a TXT record lookup tool after making changes.',
        },
    ],
    relatedPages: ['spf', 'dmarc', 'mx', 'ns', 'a'],
    dataSource: 'dns',
};

export const SPF_PAGE: SEOPageConfig = {
    slug: 'spf',
    title: (d) => `${d} SPF Record Checker: Email Authentication`,
    description: (d) => `SPF record checker for ${d}. Parse SPF mechanisms, check authorized senders, and verify ${d}'s email authentication setup.`,
    h1: (d) => `${d} SPF Record Checker`,
    intro: (d) => `Use this SPF record checker to analyze the email authentication setup for ${d}. SPF (Sender Policy Framework) specifies which mail servers are authorized to send email on behalf of ${d}.`,
    landingDescription: 'Free SPF record checker: parse SPF mechanisms, verify authorized email senders, and check DNS lookup limits for any domain.',
    sections: (d) => [
        {
            heading: `SPF Record Check for ${d}`,
            paragraphs: [
                `SPF identifies hosts authorized to use ${d} as the envelope sender domain.`,
                `An SPF record cannot prove who sent a message. DMARC checks alignment with the visible From address.`,
                `This SPF record checker breaks down each component of ${d}'s SPF record, showing which IP ranges and services are included and whether the policy ends with a hard fail (-all), soft fail (~all), or neutral (?all) for unauthorized senders.`,
            ],
        },
        {
            heading: 'What Is SPF?',
            paragraphs: [
                `SPF (Sender Policy Framework), defined in RFC 7208, works by publishing a DNS TXT record that lists the IP addresses and domains allowed to send email for ${d}. Receiving mail servers check this record to verify that incoming email actually comes from an authorized source.`,
                `SPF checks the envelope sender or HELO identity. DKIM and DMARC help receivers evaluate the visible From address.`,
            ],
        },
        {
            heading: 'SPF Syntax Explained',
            paragraphs: [
                `An SPF record starts with "v=spf1" and contains one or more mechanisms: "ip4:" and "ip6:" specify allowed IP ranges, "include:" references another domain's SPF record, "a" allows the domain's own A record IPs, "mx" allows IPs from MX records, and "all" is the catch-all at the end.`,
                `A matching mechanism gives pass (+), fail (-), soft fail (~) or neutral (?). The default is pass. Each receiver decides how to handle the result.`,
            ],
        },
        {
            heading: 'SPF Best Practices',
            paragraphs: [
                `At most ten DNS-querying terms may be evaluated, including nested ones. A path reaching an eleventh returns permerror. An earlier match can end the check sooner.`,
                `Use "-all" instead of "~all" once you're confident all legitimate senders for ${d} are included. Regularly audit the "include:" entries to remove services ${d} no longer uses.`,
                `Monitor SPF alignment with DMARC reports. DMARC aggregate reports will show you if legitimate email from ${d} is failing SPF checks, which helps identify missing authorized senders.`,
            ],
        },
        {
            heading: 'Frequently Asked Questions',
            paragraphs: [
                `Does ${d} have SPF?. The SPF analysis for ${d} shows whether the domain has a published SPF record and details its contents. If no SPF record is found, ${d} has not configured email sender authorization.`,
                `Which SPF policy applies? The first matching mechanism determines the result. An all mechanism always matches and disables redirect.`,
                `Does SPF prevent impersonation? SPF alone does not verify the visible From address. Check DKIM and DMARC as well.`,
                `Why is email from ${d} going to spam?. If SPF checks are failing, email from ${d} may be flagged as suspicious. Verify that all sending servers and services are included in the SPF record.`,
            ],
        },
    ],
    genericSections: [
        {
            heading: 'What Is SPF?',
            paragraphs: [
                'SPF (Sender Policy Framework), defined in RFC 7208, is an email authentication protocol that specifies which mail servers are authorized to send email for a domain. It works by publishing a DNS TXT record listing allowed IP addresses and domains.',
                'SPF checks the envelope sender or HELO identity. DKIM and DMARC help receivers evaluate the visible From address.',
            ],
        },
        {
            heading: 'SPF Syntax Explained',
            paragraphs: [
                'An SPF record starts with "v=spf1" and contains mechanisms: "ip4:" and "ip6:" specify allowed IP ranges, "include:" references another domain\'s SPF record, "a" allows the domain\'s own A record IPs, "mx" allows IPs from MX records, and "all" is the catch-all.',
                'Qualifiers modify evaluation: "+" means pass (default), "-" means hard fail, "~" means soft fail, and "?" means neutral. Best practice is to end with "-all" once all legitimate senders are accounted for.',
            ],
        },
        {
            heading: 'SPF Best Practices',
            paragraphs: [
                'At most ten DNS-querying terms may be evaluated, including nested ones. A path reaching an eleventh returns permerror. An earlier match can end the check sooner.',
                'Regularly audit "include:" entries to remove unused services.',
            ],
        },
        {
            heading: 'Check Your SPF Record Now',
            paragraphs: [
                'Check SPF mechanisms, review common syntax problems and estimate the maximum number of DNS-querying terms.',
                'SPF works best alongside DMARC. After checking your SPF record, use the DMARC Checker to verify your authentication policy, or run a full Email Security Checker audit to assess SPF, DMARC, MTA-STS, and BIMI together.',
            ],
        },
    ],
    genericFaqs: [
        {
            question: 'What is SPF and why is it important?',
            answer: 'SPF lets receivers check if a sending server is authorized for the envelope sender domain. The result is one input to a delivery decision.',
        },
        {
            question: 'What should my SPF record look like?',
            answer: 'An SPF record starts with "v=spf1". For example, "v=spf1 include:_spf.google.com -all" allows senders that pass the included Google policy. Other senders fail SPF.',
        },
        {
            question: 'Can a domain have multiple SPF records?',
            answer: 'No. RFC 7208 specifies that a domain must have at most one SPF record. Having multiple SPF records causes a "permerror" result, which means receiving servers cannot determine your SPF policy and may reject or flag your email. If you need to authorize multiple services, combine them into a single SPF record using multiple "include:" mechanisms.',
        },
        {
            question: 'What does the DNS lookup limit in SPF mean?',
            answer: 'The SPF limit covers ten evaluated DNS terms. It includes a, mx, ptr, exists, include and redirect, including nested terms. The actual count depends on matches along the path.',
        },
        {
            question: 'What\'s the difference between "~all" and "-all" in SPF records?',
            answer: 'A remaining sender gets a soft fail with "~all" or a fail with "-all". Neither result guarantees rejection.',
        },
    ],
    relatedPages: ['dmarc', 'mx', 'txt', 'a', 'ns'],
    dataSource: 'email',
};

export const DMARC_PAGE: SEOPageConfig = {
    slug: 'dmarc',
    title: (d) => `${d} DMARC Checker: Email Policy Analysis`,
    description: (d) => `Check the published or inherited DMARC policy, testing flag, alignment settings and reporting addresses for ${d}.`,
    h1: (d) => `${d} DMARC Checker`,
    intro: (d) => `Use this DMARC checker to analyze the email authentication policy for ${d}. DMARC builds on SPF and DKIM to control how receiving servers handle unauthenticated email claiming to come from ${d}.`,
    landingDescription: 'Free DMARC checker: analyze DMARC policies, check enforcement levels, SPF/DKIM alignment, and reporting configuration for any domain.',
    sections: (d) => [
        {
            heading: `DMARC Check for ${d}`,
            paragraphs: [
                `This checker starts at _dmarc.${d}. If no policy is found there, it checks parent domains using the bounded DNS tree walk in RFC 9989.`,
                `DMARC also provides ${d}'s administrators with visibility into who is sending email using their domain. Through aggregate reports (rua) and forensic reports (ruf), domain owners can monitor authorized and unauthorized email activity.`,
                `This DMARC checker shows ${d}'s current DMARC policy, alignment settings, and reporting configuration. A well-configured DMARC policy is essential for protecting ${d} from email spoofing and phishing attacks.`,
            ],
        },
        {
            heading: 'What Is DMARC?',
            paragraphs: [
                `DMARC is an email authentication policy layer that sits on top of SPF and DKIM. While SPF verifies the sending server and DKIM verifies the message hasn't been altered, DMARC ties them together by requiring that at least one of these checks "aligns" with the From header domain.`,
                `Without DMARC, even if ${d} has SPF and DKIM configured, receiving servers have no instruction on what to do when authentication fails. DMARC fills this gap by providing an explicit policy (none, quarantine, or reject) and a feedback mechanism through reporting.`,
            ],
        },
        {
            heading: 'DMARC Policies Explained',
            paragraphs: [
                `A monitoring policy (p=none) requests no action. The other policies request quarantine or rejection of messages that fail DMARC. Receivers decide how to handle each message.`,
                `RFC 9989 retired the percentage tag (pct). In testing mode (t=y), a reject policy requests quarantine and a quarantine policy requests monitoring.`,
                `Most organizations roll out DMARC in phases: start with "p=none" to gather data, analyze reports to identify all legitimate email sources, add them to SPF/DKIM, then move to "p=quarantine" and finally "p=reject". ${d}'s current policy level reveals where it sits in this rollout.`,
            ],
        },
        {
            heading: 'DMARC Alignment',
            paragraphs: [
                `DMARC passes if SPF or DKIM passes with an authenticated domain aligned to the From address.`,
                `Alignment can be "strict" (exact domain match only) or "relaxed" (organizational domain match, allowing subdomains). The "aspf" tag controls SPF alignment and "adkim" controls DKIM alignment. Most domains use relaxed alignment (the default) because it's more flexible while still providing good protection.`,
            ],
        },
        {
            heading: 'Frequently Asked Questions',
            paragraphs: [
                `Does ${d} have DMARC?. The DMARC analysis for ${d} shows whether the domain has a published DMARC record at _dmarc.${d}. If no record is found, ${d} has not configured a DMARC policy.`,
                `What is ${d}'s DMARC policy?. The policy level (none, quarantine, or reject) is reported in the DMARC analysis. "reject" provides the strongest protection, while "none" is monitoring-only.`,
                `Does ${d} request enforcement? Check the policy, subdomain overrides and testing flag. DNS does not show actual delivery decisions.`,
                `How do I set up DMARC for my domain?, Start by creating a TXT record at _dmarc.yourdomain.com with the value "v=DMARC1; p=none; rua=mailto:dmarc-reports@yourdomain.com". Monitor the reports, then gradually increase enforcement to quarantine and reject.`,
            ],
        },
    ],
    genericSections: [
        {
            heading: 'What Is DMARC?',
            paragraphs: [
                'DMARC (Domain-based Message Authentication, Reporting & Conformance) is an email authentication policy layer that builds on SPF and DKIM. While SPF verifies the sending server and DKIM verifies message integrity, DMARC ties them together by requiring alignment with the From header domain.',
                'Without DMARC, receiving servers have no instruction on what to do when SPF or DKIM checks fail. DMARC fills this gap with an explicit policy (none, quarantine, or reject) and a reporting mechanism for domain owners.',
            ],
        },
        {
            heading: 'DMARC Policies Explained',
            paragraphs: [
                'A monitoring policy (p=none) requests no action. The other policies request quarantine or rejection of messages that fail DMARC. Receivers decide how to handle each message.',
                'Most organizations roll out DMARC in phases: start with "p=none" to gather data, analyze reports to identify all legitimate email sources, configure SPF/DKIM, then move to "p=quarantine" and finally "p=reject".',
            ],
        },
        {
            heading: 'DMARC Alignment and Reporting',
            paragraphs: [
                'DMARC requires that either SPF or DKIM "aligns" with the From header domain. Alignment can be "strict" (exact match) or "relaxed" (organizational domain match, allowing subdomains). Most domains use relaxed alignment for flexibility.',
                'DMARC aggregate reports (rua) provide visibility into who is sending email using a domain. Forensic reports (ruf) provide details on individual authentication failures. These reports help domain owners identify unauthorized use and fix configuration issues.',
            ],
        },
        {
            heading: 'Check Your DMARC Policy Now',
            paragraphs: [
                'Check policy discovery, the testing flag, alignment settings and reporting addresses. A legacy pct tag is shown only when published.',
                'DMARC depends on SPF and DKIM. After reviewing your DMARC policy, use the SPF Record Checker to verify sender authorization, or run the Email Security Checker for a complete audit of MX, SPF, DMARC, MTA-STS, and BIMI records.',
            ],
        },
    ],
    genericFaqs: [
        {
            question: 'What is DMARC and what does it protect?',
            answer: 'DMARC links SPF and DKIM results to the visible From address and lets a domain publish preferences for handling and reporting failures.',
        },
        {
            question: 'What should my DMARC record contain?',
            answer: 'A basic DMARC record looks like: "v=DMARC1; p=none; rua=mailto:dmarc-reports@yourdomain.com". The "v" tag identifies the DMARC version, "p" sets the policy (none, quarantine, or reject), and "rua" specifies where to send aggregate reports. Start with "p=none" to gather data, then increase enforcement to "quarantine" and eventually "reject".',
        },
        {
            question: 'What\'s the difference between DMARC, SPF, and DKIM?',
            answer: 'SPF verifies that the sending server\'s IP is authorized for the domain. DKIM verifies that the email content hasn\'t been tampered with using cryptographic signatures. DMARC ties them together by requiring that at least one (SPF or DKIM) aligns with the From header domain, and provides a policy for handling failures. All three work together for comprehensive email authentication.',
        },
        {
            question: 'What does a DMARC policy of "none" mean?',
            answer: 'A policy of "p=none" requests monitoring. Receivers may still filter messages using their own rules. A rua address lets participating receivers send aggregate reports.',
        },
        {
            question: 'Why am I getting DMARC failures?',
            answer: 'DMARC failures occur when neither SPF nor DKIM aligns with the From header domain. Common causes include: sending through a service not listed in your SPF record, missing or misconfigured DKIM signing, email forwarding that breaks SPF alignment, and third-party services sending on your behalf without proper authentication setup. Review your DMARC aggregate reports to identify the specific sources of failure.',
        },
    ],
    relatedPages: ['spf', 'mx', 'txt', 'ns', 'whois'],
    dataSource: 'email',
};

export const WHOIS_PAGE: SEOPageConfig = {
    slug: 'whois',
    title: (d) => `${d} WHOIS Lookup: Domain Registration Info`,
    description: (d) => `WHOIS information for ${d}. View registration dates, registrar, expiration, nameservers, domain status, and DNSSEC delegation reports for ${d}.`,
    h1: (d) => `${d} WHOIS Lookup`,
    intro: (d) => `Use this WHOIS lookup tool to view public registration information for ${d}, including when the domain was registered, when it expires, which registrar manages it, and the current nameservers.`,
    landingDescription: 'Free WHOIS lookup tool: check domain registration dates, registrar info, expiration, nameservers, and DNSSEC delegation information where available.',
    sections: (d) => [
        {
            heading: `WHOIS Lookup Results for ${d}`,
            paragraphs: [
                `This WHOIS lookup shows key registration details for ${d}: the date it was first registered, when it was last updated, and when it's set to expire. This information is maintained by ${d}'s registrar and published through the WHOIS/RDAP protocol.`,
                `Registration dates for ${d} can indicate the domain's maturity and trustworthiness. Older domains that have been continuously registered tend to have more established reputations. The expiration date tells you when ${d}'s registration needs to be renewed to remain active.`,
                `LDNS uses the registry’s RDAP service when listed by IANA over HTTPS. Otherwise the website queries a legacy WHOIS server if available. For hosted subdomains, check the registered name shown above.`,
            ],
        },
        {
            heading: 'What Is WHOIS?',
            paragraphs: [
                `WHOIS is a query-and-response protocol used to look up information about registered domain names like ${d}. It reveals the registrar, registration and expiration dates, nameservers, and domain status codes. Originally created in the early days of the internet, WHOIS data is maintained by domain registrars and registries.`,
                `The traditional WHOIS protocol (port 43) is being replaced by RDAP, which provides structured JSON responses and better access controls. Both serve the same purpose: making domain registration data publicly accessible for transparency and accountability.`,
            ],
        },
        {
            heading: 'Understanding Domain Status Codes',
            paragraphs: [
                `Domain status codes for ${d} indicate its current state and any restrictions in place. Common statuses include "clientTransferProhibited" (transfer locked by the registrar), "clientDeleteProhibited" (deletion locked), and "ok" or "active" (normal operation with no restrictions).`,
                `Statuses prefixed with "client" are set by the registrar at the domain owner's request, while "server" prefixes indicate restrictions set by the registry. If ${d} shows "redemptionPeriod" or "pendingDelete", the domain is in the process of being released. "serverHold" means the registry has suspended the domain.`,
            ],
        },
        {
            heading: 'WHOIS Privacy and GDPR',
            paragraphs: [
                `Since GDPR took effect in 2018, many registrars redact personal information from WHOIS results for domains like ${d}. Contact details for registrants (especially European ones), are typically hidden behind privacy services, showing only the registrar's privacy proxy information.`,
                `Even without GDPR, many domain owners opt for WHOIS privacy protection to prevent spam, social engineering, and domain-related scams. If ${d}'s WHOIS data shows redacted contact information, this is standard practice and does not indicate anything unusual about the domain.`,
            ],
        },
        {
            heading: 'Domain Registration Lifecycle',
            paragraphs: [
                `Every domain like ${d} follows a lifecycle: registration, active use, renewal, and potentially expiration. After expiration, a domain enters a grace period (typically 30 days), then a redemption period (another 30 days at a higher recovery fee), and finally becomes available for anyone to register.`,
                `Monitoring ${d}'s expiration date is critical for domain owners. Letting a domain expire can result in loss of the domain, website downtime, email disruption, and potential acquisition by domain squatters. Many registrars offer auto-renewal to prevent accidental expiration.`,
            ],
        },
        {
            heading: 'Frequently Asked Questions',
            paragraphs: [
                `When was ${d} registered?, The registration date appears in ${d}'s WHOIS data. This indicates when ${d} was first registered with a domain registrar.`,
                `When does ${d} expire?. The expiration date in ${d}'s WHOIS data shows when its current registration period ends. The domain must be renewed before this date to remain active.`,
                `Who is the registrar for ${d}?. The registrar name is listed in the WHOIS data. The registrar is the company through which ${d}'s registration is managed (e.g., GoDaddy, Namecheap, Cloudflare, Google Domains).`,
                `Is ${d} available to register? Check availability with a registrar. A missing response is inconclusive.`,
            ],
        },
    ],
    genericSections: [
        {
            heading: 'What Is WHOIS?',
            paragraphs: [
                'WHOIS is a query-and-response protocol used to look up registration information about domain names. It reveals the registrar, registration and expiration dates, nameservers, and domain status codes.',
                'The traditional WHOIS protocol (port 43) is being replaced by RDAP (Registration Data Access Protocol), which provides structured JSON responses and better access controls. Both serve the same purpose: making domain registration data publicly accessible.',
            ],
        },
        {
            heading: 'Understanding Domain Status Codes',
            paragraphs: [
                'Domain status codes indicate a domain\'s current state. Common statuses include "clientTransferProhibited" (transfer locked), "clientDeleteProhibited" (deletion locked), and "ok" or "active" (normal operation).',
                '"Client" prefixed statuses are set by the registrar, while "server" prefixes are set by the registry. Statuses like "redemptionPeriod" or "pendingDelete" indicate a domain is being released.',
            ],
        },
        {
            heading: 'WHOIS Privacy and Domain Lifecycle',
            paragraphs: [
                'Since GDPR took effect in 2018, many registrars redact personal information from WHOIS results. Contact details are typically hidden behind privacy services. This is standard practice and does not indicate anything unusual.',
                'Every domain follows a lifecycle: registration, active use, renewal, and potentially expiration. After expiration, a domain enters a grace period (~30 days), then a redemption period (~30 days at higher cost), and finally becomes available for public registration.',
            ],
        },
        {
            heading: 'Run a Free WHOIS Lookup',
            paragraphs: [
                'Enter any domain above to view its registration data via RDAP, the modern successor to legacy WHOIS. Results include registrar, registration and expiration dates, nameservers, domain status codes, and DNSSEC information.',
                'Want to investigate further? Use the NS Lookup to verify the domain\'s nameservers match its WHOIS data, or try the RDAP Lookup for additional registration details and reported events.',
            ],
        },
    ],
    genericFaqs: [
        {
            question: 'What is WHOIS and how is it different from RDAP?',
            answer: 'WHOIS is a legacy protocol (port 43) for querying domain registration data. RDAP (Registration Data Access Protocol) is its modern replacement, providing structured JSON responses, standardized access controls, and better internationalization support. RDAP is now the preferred method used by registries and registrars. This tool uses RDAP first, with a WHOIS fallback for registries without an HTTPS RDAP listing.',
        },
        {
            question: 'What information can I find with a WHOIS lookup?',
            answer: 'A WHOIS lookup reveals public registration information including: the domain registrar, registration and expiration dates, last update date, nameservers, domain status codes (like clientTransferProhibited), and DNSSEC status. Use this WHOIS lookup tool to check any domain. Depending on privacy settings, it may also show registrant contact information.',
        },
        {
            question: 'Can I hide my personal information in WHOIS/RDAP records?',
            answer: 'Yes. Most registrars offer WHOIS privacy protection services that replace your personal contact information with proxy details. Additionally, since GDPR took effect in 2018, registrars automatically redact personal data for European registrants. Many registrars now offer free privacy protection for all customers regardless of location.',
        },
        {
            question: 'Why is RDAP replacing WHOIS?',
            answer: 'RDAP replaces WHOIS because the original protocol had significant limitations: unstructured text responses that varied between registrars, no standardized access controls, no support for internationalized domain names, and no built-in authentication. RDAP addresses all of these issues with structured JSON, standardized queries, and secure access mechanisms.',
        },
        {
            question: 'What\'s the difference between registrant, admin, and technical contacts?',
            answer: 'The registrant is the legal owner of the domain. The admin contact has authority to make administrative decisions about the domain. The technical contact manages the domain\'s DNS and technical infrastructure. In practice, small organizations often use the same person for all three roles, while large organizations may assign different departments to each role.',
        },
    ],
    relatedPages: ['ns', 'a', 'mx', 'ip', 'txt'],
    dataSource: 'rdap',
};

export const IP_PAGE: SEOPageConfig = {
    slug: 'ip',
    recordType: 'A',
    title: (d) => `${d} IP Lookup: IPv4 & IPv6 Addresses`,
    description: (d) => `IP lookup for ${d}. See which IPv4 and IPv6 addresses the selected resolver returns.`,
    h1: (d) => `${d} IP Lookup`,
    intro: (d) => `See the A and AAAA records returned for ${d}. Answers can vary by resolver, time and location.`,
    landingDescription: 'Free IP lookup tool: find IPv4 and IPv6 addresses, and inspect DNS answers for a domain.',
    sections: (d) => [
        {
            heading: `${d}'s IP Address Information`,
            paragraphs: [
                `${d}'s IP addresses identify the servers that the domain currently resolves to. IPv4 addresses come from A records and IPv6 addresses come from AAAA records. When your browser connects to ${d}, it uses one of these addresses to establish a connection.`,
                `Several addresses can reflect load balancing or a CDN. DNS cannot confirm whether failover works.`,
                `A and AAAA records together show that ${d} publishes both address families. Reachability requires a connection test.`,
            ],
        },
        {
            heading: 'What Is an IP Address?',
            paragraphs: [
                `An IP (Internet Protocol) address is a numerical label assigned to every device connected to the internet. IPv4 addresses use 32 bits (e.g., 192.0.2.1) and IPv6 addresses use 128 bits (e.g., 2001:0db8::1). Domain names like ${d} are human-readable names that map to these addresses via DNS.`,
                `When you visit ${d}, your browser first performs a DNS lookup to translate the domain name into an IP address. It then establishes a TCP connection to that IP address on port 443 (HTTPS) or port 80 (HTTP) to load the website.`,
            ],
        },
        {
            heading: 'IPv4 vs IPv6',
            paragraphs: [
                `IPv4 supports approximately 4.3 billion unique addresses, which have been fully allocated since 2011. IPv6 was created to solve this exhaustion problem, providing a vastly larger address space of 340 undecillion addresses (3.4 × 10^38).`,
                `AAAA records identify IPv6 addresses returned for ${d}. An empty answer applies to this lookup.`,
                `Many CDN and cloud providers automatically provide IPv6 support. If ${d} uses Cloudflare, AWS CloudFront, or similar services, it likely supports IPv6 through the provider's infrastructure even if the origin server is IPv4-only.`,
            ],
        },
        {
            heading: 'Shared vs Dedicated IP Addresses',
            paragraphs: [
                `On shared hosting, multiple domains share the same IP address. The web server uses the HTTP Host header (or TLS SNI extension) to route requests to the correct website. If ${d} shares an IP with other domains, this is standard practice and does not affect performance or security.`,
                `Dedicated IP addresses give a single domain its own address. This can be important for certain SSL certificate configurations on legacy systems, email deliverability (dedicated IPs build their own reputation), and regulatory requirements. Check whether ${d}'s IP address is shared by performing a reverse DNS lookup.`,
            ],
        },
        {
            heading: `IP Lookup for ${d}`,
            paragraphs: [
                `This IP lookup tool automatically queries DNS for ${d}'s A and AAAA records. You can also use command-line tools: "dig ${d} A" and "dig ${d} AAAA" on Linux/macOS, "nslookup ${d}" on Windows, or "ping ${d}" to see the resolved IP address.`,
                `IP addresses for ${d} can change over time: especially if the domain uses a CDN, cloud hosting, or dynamic DNS. Always perform a fresh IP lookup rather than relying on cached results when troubleshooting connectivity issues.`,
            ],
        },
        {
            heading: 'Frequently Asked Questions',
            paragraphs: [
                `What is ${d}'s IP address?: The current IPv4 and IPv6 addresses for ${d} come from its DNS A and AAAA records.`,
                `Which IPv6 addresses were returned for ${d}? Check the AAAA records above.`,
                `How many addresses were returned for ${d}? The counts above reflect one DNS response per record type.`,
                `Why does ${d}'s IP address keep changing?, Domains using CDNs or cloud services often return different IP addresses based on your geographic location or current server load. This is normal behavior designed to optimize performance.`,
            ],
        },
    ],
    genericSections: [
        {
            heading: 'What Is an IP Address?',
            paragraphs: [
                'An IP (Internet Protocol) address is a numerical label assigned to every device connected to the internet. IPv4 addresses use 32 bits (e.g., 192.0.2.1) and IPv6 addresses use 128 bits (e.g., 2001:0db8::1). Domain names are human-readable names that map to these addresses via DNS.',
                'When you visit a website, your browser first performs a DNS lookup to translate the domain name into an IP address, then establishes a TCP connection to that address to load the site.',
            ],
        },
        {
            heading: 'IPv4 vs IPv6',
            paragraphs: [
                'IPv4 supports approximately 4.3 billion unique addresses, which have been fully allocated since 2011. IPv6 was created to solve this exhaustion problem, providing 340 undecillion addresses (3.4 x 10^38).',
                'Modern websites should support both protocols. Many CDN and cloud providers automatically provide IPv6 support through their infrastructure, even if the origin server is IPv4-only.',
            ],
        },
        {
            heading: 'Shared vs Dedicated IP Addresses',
            paragraphs: [
                'On shared hosting, multiple domains share the same IP address. The web server uses the HTTP Host header or TLS SNI extension to route requests to the correct website. This is standard practice and does not affect performance.',
                'Dedicated IP addresses give a single domain its own address. This can matter for certain SSL configurations on legacy systems, email deliverability (dedicated IPs build their own reputation), and regulatory requirements.',
            ],
        },
        {
            heading: 'Run a Free IP Lookup',
            paragraphs: [
                'Enter any domain above to see its IPv4 and IPv6 addresses instantly. This IP lookup tool queries live DNS A and AAAA records and shows which addresses the resolver returned. No command-line tools or installations needed.',
                'For more DNS details, use the A Record Lookup for in-depth IPv4 analysis, the NS Lookup to find the domain\'s authoritative nameservers, or the WHOIS Lookup to check domain registration and expiration dates.',
            ],
        },
    ],
    genericFaqs: [
        {
            question: 'What\'s the difference between IPv4 and IPv6 addresses?',
            answer: 'IPv4 addresses are 32-bit numbers written as four decimal octets (e.g., 192.0.2.1), providing about 4.3 billion unique addresses. IPv6 addresses are 128-bit numbers written in hexadecimal groups (e.g., 2001:db8::1), providing a virtually unlimited address space. IPv4 addresses are fully allocated, which is why IPv6 was developed as its successor.',
        },
        {
            question: 'How accurate is IP geolocation?',
            answer: 'Location estimates vary by network and provider. An address can identify a CDN edge or VPN exit, far from the actual server or user.',
        },
        {
            question: 'Why would a domain have multiple IP addresses?',
            answer: 'A network may publish multiple addresses for load balancing, availability or geographic routing. The DNS answer alone cannot confirm the deployment.',
        },
        {
            question: 'Can an IP lookup reveal my exact home address?',
            answer: 'An IP lookup can estimate the area associated with a network. It cannot provide a precise home address.',
        },
        {
            question: 'Does my domain need IPv6 support?',
            answer: 'While not strictly required today, IPv6 support is increasingly recommended. Some networks and regions are IPv6-only, meaning users on those networks cannot reach IPv4-only domains without translation services. Many cloud providers and CDNs offer automatic IPv6 support at no additional cost. Adding AAAA records to your domain future-proofs it for the ongoing IPv6 transition.',
        },
    ],
    relatedPages: ['a', 'ns', 'mx', 'whois', 'txt'],
    dataSource: 'dns',
};

export const RDAP_PAGE: SEOPageConfig = {
    slug: 'rdap',
    title: (d) => `${d} RDAP Lookup: Registration Data`,
    description: (d) => `RDAP lookup for ${d}. View public domain registration data including registrar, status codes, nameservers, events, contacts, and DNSSEC via the modern RDAP protocol.`,
    h1: (d) => `${d} RDAP Lookup`,
    intro: (d) => `Use this RDAP lookup tool to retrieve available registration details for ${d}. RDAP (Registration Data Access Protocol) is the modern successor to WHOIS, providing structured, machine-readable domain registration data.`,
    landingDescription: 'Free RDAP lookup tool: view public domain registration data including registrar, dates, status codes, nameservers, events, and DNSSEC via the modern RDAP protocol.',
    sections: (d) => [
        {
            heading: `RDAP Registration Data for ${d}`,
            paragraphs: [
                `This RDAP lookup retrieves the authoritative registration record for ${d} directly from the domain registry. Unlike legacy WHOIS, RDAP returns structured JSON data with standardized fields, making it easier to parse and process programmatically.`,
                `The RDAP response for ${d} may include the registrar of record, registration events (created, updated, expires, transferred), domain status codes, nameserver delegation, and DNSSEC signing information. Contact details may be redacted for privacy compliance.`,
                `RDAP data for ${d} comes from the registry responsible for the domain's TLD. For .com and .net domains, this is Verisign. For ccTLDs like .uk or .de, it's the respective country's registry. This data is the authoritative source of truth for ${d}'s registration.`,
            ],
        },
        {
            heading: 'What Is RDAP?',
            paragraphs: [
                `RDAP (Registration Data Access Protocol), defined in RFC 7480, 7484, is the IETF-standardized replacement for the legacy WHOIS protocol. While WHOIS dates back to the 1980s and returns unstructured text, RDAP provides JSON responses with consistent field names, proper Unicode support, and built-in access controls.`,
                `RDAP queries for ${d} are made over HTTPS, providing encryption and authentication that legacy WHOIS (port 43, plaintext) cannot offer. This makes RDAP more secure and reliable, especially for automated queries and integration with other systems.`,
            ],
        },
        {
            heading: 'Understanding Domain Status Codes',
            paragraphs: [
                `The RDAP response for ${d} includes EPP (Extensible Provisioning Protocol) status codes that indicate the domain's current state. Common statuses include "clientTransferProhibited" (transfer locked by registrar), "clientDeleteProhibited" (deletion locked), "serverHold" (registry suspension), and "active" or "ok" (normal operation).`,
                `Status codes prefixed with "client" are set by ${d}'s registrar at the domain owner's request. Codes prefixed with "server" are set by the registry and typically indicate policy enforcement or legal holds. If ${d} shows "redemptionPeriod" or "pendingDelete", the domain is in the process of being released.`,
            ],
        },
        {
            heading: 'RDAP Events and Registration Timeline',
            paragraphs: [
                `RDAP can provide selected events for the registered domain behind ${d}, including when the domain was first registered, when it was last updated, when it expires, and when it was transferred between registrars. This timeline is more comprehensive than what legacy WHOIS typically provides.`,
                `The "registration" event shows when ${d} was originally created. The "expiration" event indicates when the current registration period ends. Domains must be renewed before expiration to remain active. The "last changed" or "last update" event reflects the most recent modification to ${d}'s registration data.`,
            ],
        },
        {
            heading: 'DNSSEC Information',
            paragraphs: [
                `RDAP responses include DNSSEC (Domain Name System Security Extensions) data for ${d}, showing whether the domain is signed and which cryptographic algorithms are in use. DNSSEC protects against DNS spoofing by enabling cryptographic verification of DNS responses.`,
                `If ${d} has DNSSEC enabled, the RDAP response will include DS (Delegation Signer) records that link the domain to its DNSSEC keys. A signed domain provides stronger security guarantees for visitors, as DNS responses can be verified as authentic.`,
            ],
        },
        {
            heading: 'Frequently Asked Questions',
            paragraphs: [
                `What registrar manages ${d}?, The registrar name and IANA ID appear in ${d}'s RDAP response. The registrar is the company through which ${d}'s registration is maintained.`,
                `When does ${d} expire?. The expiration event in the RDAP data shows when ${d}'s current registration period ends. The domain must be renewed before this date.`,
                `Is ${d} DNSSEC signed?, Check the secureDNS section of the RDAP response. If delegation is signed and DS records are present, the domain has DNSSEC enabled.`,
                `Why is contact information redacted?, GDPR and other privacy regulations require registrars to redact personal data from public RDAP responses. Contact details may show "REDACTED FOR PRIVACY" or similar placeholder text.`,
            ],
        },
    ],
    genericSections: [
        {
            heading: 'What Is RDAP?',
            paragraphs: [
                'RDAP (Registration Data Access Protocol) is the modern, IETF-standardized replacement for the legacy WHOIS protocol. Defined in RFC 7480: 7484, RDAP provides structured JSON responses over HTTPS with consistent field names, proper internationalization, and built-in access controls.',
                'Unlike WHOIS (which dates to the 1980s and uses plaintext on port 43), RDAP offers encryption, authentication, and machine-readable output. This makes it the preferred protocol for programmatic access to domain registration data.',
            ],
        },
        {
            heading: 'RDAP vs WHOIS',
            paragraphs: [
                'WHOIS returns unstructured text that varies between registrars, making parsing difficult. RDAP returns standardized JSON with defined schemas, ensuring consistent data across all registries and registrars.',
                'RDAP supports proper Unicode for internationalized domain names (IDNs), provides differentiated access levels for authenticated users, and includes links to related resources. WHOIS has none of these capabilities.',
            ],
        },
        {
            heading: 'Understanding RDAP Responses',
            paragraphs: [
                'An RDAP response includes: the domain handle and LDH (Letter-Digit-Hyphen) name, registration events (created, updated, expires, transferred), EPP status codes, nameserver references, DNSSEC information, and entity contacts (often redacted for privacy).',
                'Status codes like "clientTransferProhibited" and "serverDeleteProhibited" indicate locks on the domain. Events provide a timeline of registration activity. The secureDNS section shows DNSSEC signing status.',
            ],
        },
        {
            heading: 'Run a Free RDAP Lookup',
            paragraphs: [
                'Enter any domain above to retrieve its complete RDAP registration record. This tool queries the authoritative registry for the domain\'s TLD and returns the full JSON response with all available fields: registrar, events, status codes, nameservers, and DNSSEC data.',
                'For a simplified view of registration data, try the WHOIS Lookup tool. To check DNS configuration, use the NS Lookup for nameservers or the DNS Lookup for a complete record overview.',
            ],
        },
    ],
    genericFaqs: [
        {
            question: 'What is RDAP and how is it different from WHOIS?',
            answer: 'RDAP (Registration Data Access Protocol) is the modern replacement for WHOIS, standardized by the IETF in RFCs 7480, 7484. While WHOIS returns unstructured text over plaintext port 43, RDAP provides structured JSON responses over HTTPS. RDAP offers consistent field names across all registries, proper Unicode support for internationalized domains, differentiated access levels, and machine-readable output that\'s easy to parse programmatically.',
        },
        {
            question: 'What information does an RDAP lookup return?',
            answer: 'An RDAP lookup returns comprehensive domain registration data including: the registrar of record, registration and expiration dates, last update timestamp, EPP status codes (like clientTransferProhibited), nameserver delegation, DNSSEC signing information, and entity contacts. Contact details are often redacted for privacy compliance under GDPR and similar regulations.',
        },
        {
            question: 'Why should I use RDAP instead of WHOIS?',
            answer: 'RDAP is more reliable, secure, and easier to work with than WHOIS. It uses HTTPS for encrypted queries, returns standardized JSON that\'s consistent across registries, supports internationalized domain names properly, and is actively maintained by ICANN and the IETF. Legacy WHOIS is being phased out by many registries in favor of RDAP.',
        },
        {
            question: 'What do the domain status codes in RDAP mean?',
            answer: 'EPP status codes indicate a domain\'s current state. "clientTransferProhibited" means the registrar has locked transfers at the owner\'s request. "serverHold" means the registry has suspended the domain. "active" or "ok" indicates normal operation. "redemptionPeriod" means the domain expired and is in a recovery window. "pendingDelete" means it will soon be released for public registration.',
        },
        {
            question: 'Does RDAP show who owns a domain?',
            answer: 'RDAP can include registrant contact information, but this data is often redacted for privacy. Since GDPR took effect in 2018, most registrars display "REDACTED FOR PRIVACY" or proxy contact details instead of the actual registrant\'s personal information. The registrar name and technical data (dates, status, nameservers) are always visible.',
        },
    ],
    relatedPages: ['whois', 'ns', 'a', 'mx', 'ip'],
    dataSource: 'rdap',
};

// ─── Propagation Page ─────────────────────────────────────────────

export const PROPAGATION_PAGE: SEOPageConfig = {
    slug: 'propagation',
    title: (d) => `${d} DNS Propagation Check`,
    description: (d) => `Compare DNS records for ${d} from Cloudflare, Google and DNS.SB. See which answers differ and which lookups failed.`,
    h1: (d) => `${d} DNS Propagation`,
    intro: (d) => `Compare answers for ${d} from three public resolvers. Caching, traffic routing and location can all affect the results. Agreement here cannot confirm worldwide propagation.`,
    landingDescription: 'Compare DNS answers from Cloudflare, Google and DNS.SB. See record values, remaining cache times and lookup failures side by side.',
    sections: (d) => [
        {
            heading: `How to read the results for ${d}`,
            paragraphs: [
                `Each row compares answers for one record type. The comparison ignores record order and differences in time to live (TTL). It excludes unavailable answers.`,
                `An empty answer means the resolver returned no records for that type. NXDOMAIN means the resolver reported that a name does not exist. Check the target name if ${d} is an alias.`,
            ],
        },
        {
            heading: 'Why answers differ',
            paragraphs: [
                `Resolvers can keep a cached answer for ${d} until its TTL expires. A content delivery network may also return different addresses based on location or traffic, even when the configuration has stayed the same.`,
            ],
        },
        {
            heading: `Checking a change to ${d}`,
            paragraphs: [
                `Compare the answers with the values you expect. Press Refresh to query the resolvers again. Each resolver may still return its own cached copy.`,
                `Before a planned change, lower the TTL and allow the previous TTL to expire. Changing the TTL cannot shorten the lifetime of copies that resolvers already hold.`,
            ],
        },
    ],
    genericSections: [
        {
            heading: 'What is DNS propagation?',
            paragraphs: [
                'When you change a DNS record, recursive resolvers may continue to serve an older cached answer. The time it takes for resolvers to pick up the change depends in part on the previous TTL.',
                'This check samples three public resolvers from your browser. Different answers may reflect caching or deliberate traffic routing.',
            ],
        },
    ],
    relatedPages: ['a', 'ns', 'mx', 'txt'],
    dataSource: 'dns',
};

// ─── Reverse DNS Page ─────────────────────────────────────────────

export const REVERSE_DNS_PAGE: SEOPageConfig = {
    slug: 'reverse-dns',
    title: (d) => `${d} Reverse DNS Lookup: PTR Records`,
    description: (d) => `Reverse DNS (PTR) lookup for ${d}. Find the hostnames associated with ${d}'s IP addresses.`,
    h1: (d) => `${d} Reverse DNS Lookup`,
    intro: (d) => `Look up the hostnames that PTR records associate with the public IPv4 and IPv6 addresses returned for ${d}.`,
    landingDescription: 'Look up PTR records for a domain’s public IPv4 and IPv6 addresses.',
    sections: (d) => [
        {
            heading: `Reverse DNS for ${d}`,
            paragraphs: [
                `This tool queries A and AAAA records for ${d}, then looks up PTR records for each public address. It skips private and special-use addresses.`,
                `An address can have several PTR records or none. An unavailable answer means the query failed.`,
            ],
        },
        {
            heading: `How to check a PTR hostname for ${d}`,
            paragraphs: [
                `A PTR hostname may differ from ${d}. For forward confirmation, look up that hostname and check whether one of its A or AAAA records points back to the original address.`,
            ],
        },
        {
            heading: 'Reverse DNS and email',
            paragraphs: [
                `If you send mail from ${d}, check the address of the outbound mail server separately. Its address may differ from the website addresses shown here. The network operator usually manages PTR records.`,
            ],
        },
    ],
    genericSections: [
        {
            heading: 'What is reverse DNS?',
            paragraphs: [
                'Reverse DNS uses PTR records to map addresses to hostnames. The reverse lookup zone is in-addr.arpa for IPv4 and ip6.arpa for IPv6.',
                'A PTR record alone cannot confirm server identity. To check forward DNS as well, resolve the returned hostname and look for the original address.',
            ],
        },
    ],
    relatedPages: ['a', 'ip', 'mx', 'ns'],
    dataSource: 'dns',
};

// ─── Subdomains Page ──────────────────────────────────────────────

export const SUBDOMAINS_PAGE: SEOPageConfig = {
    slug: 'subdomains',
    title: (d) => `${d} Subdomain Discovery: CT Log Scanner`,
    description: (d) => `Discover subdomains of ${d} using Certificate Transparency logs. See logged names and wildcard patterns separately.`,
    h1: (d) => `${d} Subdomain Discovery`,
    intro: (d) => `Discover subdomains of ${d} by searching Certificate Transparency (CT) logs. The results include logged names and wildcard patterns. They do not establish whether a host is online.`,
    landingDescription: 'Free subdomain discovery tool, find subdomains for any domain using Certificate Transparency logs. Results come from public certificate records.',
    sections: (d) => [
        {
            heading: `${d} Subdomains from CT Logs`,
            paragraphs: [
                `Certificate Transparency logs are public, append-only databases of all SSL/TLS certificates issued by participating Certificate Authorities. By searching these logs for ${d}, we can discover subdomains that have had certificates issued for them.`,
                `LDNS queries crt.sh and can use CertSpotter as a backup. Neither lookup contacts the web server at ${d}.`,
            ],
        },
        {
            heading: `How Subdomain Discovery Works for ${d}`,
            paragraphs: [
                `When a Certificate Authority issues an SSL/TLS certificate for any subdomain of ${d}, the certificate details are recorded in Certificate Transparency logs. These logs are publicly searchable.`,
                `LDNS searches for names below ${d} in certificates that have yet to expire. Providers may limit the results. A wildcard does not identify any specific hostname.`,
            ],
        },
        {
            heading: `Using ${d}'s Subdomain Data`,
            paragraphs: [
                `Discovered subdomains of ${d} can help identify forgotten services, development environments, or unauthorized infrastructure. Domain administrators should regularly audit their subdomain footprint.`,
                `Note that CT log discovery only finds subdomains that have had SSL/TLS certificates issued. Subdomains using only HTTP or internal DNS records without certificates will not appear in these results.`,
            ],
        },
    ],
    genericSections: [
        {
            heading: 'What Are Certificate Transparency Logs?',
            paragraphs: [
                'Certificate Transparency (CT) is a framework for monitoring and auditing SSL/TLS certificates. All major CAs are required to log certificates they issue to public CT logs.',
                'Security researchers and domain owners use CT logs to detect unauthorized certificates, discover forgotten subdomains, and map an organization\'s web infrastructure.',
            ],
        },
    ],
    relatedPages: ['a', 'ns', 'mx', 'txt', 'ip'],
    dataSource: 'dns',
};

// ─── New v2 routes, minimal SEO stubs (long-form copy can grow later) ─

function stub(slug: string, name: string, blurb: string, dataSource: SEOPageConfig['dataSource'] = 'dns', record?: string): SEOPageConfig {
    return {
        slug,
        recordType: record,
        title: (d) => `${d} ${name} Lookup`,
        description: (d) => `${name} for ${d}. ${blurb}`,
        h1: (d) => `${d} ${name}`,
        intro: (d) => `${name} for ${d}. ${blurb}`,
        landingDescription: `Free ${name} lookup: ${blurb.toLowerCase()}`,
        sections: (d) => [
            {
                heading: `${d} ${name}`,
                paragraphs: [
                    `${blurb}`,
                    `These results are a snapshot for ${d}. Answers can vary by location, resolver and time.`
                ]
            },
            {
                heading: `Why ${name} Matters`,
                paragraphs: [
                    `Compare the results for ${d} with your expected configuration.`,
                    `If the values differ, check recent changes and the time of the lookup.`
                ]
            },
            {
                heading: `How LDNS Looks This Up`,
                paragraphs: [
                    dataSource === 'dns'
                        ? `Your browser asks a public DNS resolver for ${d}. The resolver may return cached data until its time to live (TTL) expires.`
                        : `This check can use cached responses. Refresh the page to repeat the lookup for ${d}.`
                ]
            }
        ],
        genericSections: [],
        relatedPages: ['a', 'mx', 'ns'],
        dataSource
    };
}

export const AAAA_PAGE = stub('aaaa', 'AAAA Records', 'Shows the IPv6 addresses returned by the resolver.', 'dns', 'AAAA');
export const CNAME_PAGE = stub('cname', 'CNAME Records', 'Shows the target of a DNS alias.', 'dns', 'CNAME');
export const CAA_PAGE = stub('caa', 'CAA Records', 'Checks the nearest CAA policy for standard and wildcard certificates, including inherited rules.', 'dns', 'CAA');
export const SOA_PAGE = stub('soa', 'SOA Record', 'Shows the primary nameserver, contact, serial number and refresh settings for a DNS zone.', 'dns', 'SOA');
export const DKIM_PAGE = stub('dkim', 'DKIM Selectors', 'Checks 22 common DKIM selectors and flags revoked or malformed key records. Other selectors may exist.', 'email');
export const HEADERS_PAGE = stub('headers', 'HTTP Headers', 'Final response headers fetched by LDNS, excluding cookies and redirect locations.', 'server');
export const SECURITY_HEADERS_PAGE = stub('security-headers', 'Security Headers', 'Audits HSTS, CSP, X-Content-Type-Options, X-Frame-Options, Referrer-Policy, and Permissions-Policy.', 'security');
export const TLS_PAGE = stub('tls', 'TLS Certificate', 'Latest logged TLS certificate by validity start, including issuer, validity and subject names.', 'security');
export const ASN_PAGE = stub('asn', 'ASN / Origin', 'Origin AS numbers, first AS name and prefix registration country, with optional RIPEstat validation.', 'server');
export const GEO_PAGE = stub('geo', 'IP Geolocation', 'Approximate location and ISP for each public IP address.', 'server');
export const SECURITY_PAGE = stub('security', 'Security Analysis', 'Logged TLS certificates, CAA policy, DNSSEC, headers, HSTS preload and well-known files.', 'security');
export const SERVER_PAGE = stub('server', 'Server Information', 'Headers, redirect chain, response time, technology stack, and security signals.', 'server');

// ─── Master Registry ───────────────────────────────────────────────

export const SEO_PAGES: Record<string, SEOPageConfig> = {
    mx: MX_PAGE,
    ns: NS_PAGE,
    a: A_PAGE,
    aaaa: AAAA_PAGE,
    cname: CNAME_PAGE,
    caa: CAA_PAGE,
    soa: SOA_PAGE,
    txt: TXT_PAGE,
    spf: SPF_PAGE,
    dmarc: DMARC_PAGE,
    dkim: DKIM_PAGE,
    whois: WHOIS_PAGE,
    ip: IP_PAGE,
    asn: ASN_PAGE,
    geo: GEO_PAGE,
    rdap: RDAP_PAGE,
    propagation: PROPAGATION_PAGE,
    'reverse-dns': REVERSE_DNS_PAGE,
    subdomains: SUBDOMAINS_PAGE,
    headers: HEADERS_PAGE,
    'security-headers': SECURITY_HEADERS_PAGE,
    tls: TLS_PAGE,
    server: SERVER_PAGE,
    security: SECURITY_PAGE
};

export { ALL_PAGE_SLUGS, PAGE_LABELS, EXISTING_PAGES } from './toolLinks';
