import type { ServerInfo, DmarcLookup } from '@ldns/core/types';
import { emailSummary, mxExplanation, mxStatus } from '@ldns/core/email-query';
import type { DnsData, DnsRecordResult, EmailData, ParsedRdapData, SecurityData } from '#lib/state.svelte.ts';

export interface FaqItem {
    question: string;
    answer: string;
}

export interface FaqPage {
    "@context": "https://schema.org";
    "@type": "FAQPage";
    mainEntity: Array<{
        "@type": "Question";
        name: string;
        acceptedAnswer: {
            "@type": "Answer";
            text: string;
        };
    }>;
}

/** Build a FAQ JSON-LD schema from a list of Q&A items */
export function buildFaqSchema(items: FaqItem[]): FaqPage {
    return {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: items.map(item => ({
            "@type": "Question" as const,
            name: item.question,
            acceptedAnswer: {
                "@type": "Answer" as const,
                text: item.answer
            }
        }))
    };
}

export function generateDnsFaqJsonLd(domainName: string, dnsData: DnsData | null): FaqPage | null {
    if (!dnsData || !domainName) return null;

    const items = Object.entries(dnsData).map(([type, records]) => {
        const question = `Which ${type} records did the resolver return for ${domainName}?`;
        const count = records.length;
        if (!count) return { question, answer: `The resolver returned no ${type} records for ${domainName}.` };

        let answer = `The resolver returned ${count} ${type} record${count === 1 ? '' : 's'} for ${domainName}.`;
        if (['A', 'AAAA', 'NS', 'CNAME', 'MX', 'SOA', 'CAA', 'PTR'].includes(type)) {
            answer += ' ' + records.map(record =>
                record.owner && record.owner !== domainName ? `${record.owner} → ${record.data}` : record.data
            ).join(', ');
        }
        if (type === 'MX') answer += ' ' + mxExplanation[mxStatus(records)];
        if (type === 'DNSKEY' || type === 'DS') answer += ' These records alone cannot confirm DNSSEC validation.';
        return { question, answer };
    });
    return items.length ? buildFaqSchema(items) : null;
}

export function generateEmailFaqJsonLd(domainName: string, data: EmailData | null): FaqPage | null {
    if (!domainName || !data) return null;
    return buildFaqSchema(emailSummary(domainName, data).map(({ label, value }) => ({
        question: `What does the ${label} check show for ${domainName}?`,
        answer: label === 'MX' && !data.unavailable.includes('MX') && !data.nonexistent
            ? mxExplanation[mxStatus(data.mx)] : value
    })));
}

export function generateRdapFaqJsonLd(domainName: string, rdapData: ParsedRdapData | null): FaqPage | null {
    if (!rdapData || !domainName) return null;
    domainName = rdapData.domainName || domainName;

    const faqItems: FaqItem[] = [];

    // Domain Registration
    const registrationQuestion = `When was ${domainName} registered?`;
    const registrationAnswer = rdapData.created
        ? `${domainName} was registered on ${new Date(rdapData.created).toLocaleDateString()}`
        : `The registration date for ${domainName} was not reported`;
    faqItems.push({ question: registrationQuestion, answer: registrationAnswer });

    // Domain Expiration
    if (rdapData.expires) {
        const question = `When does ${domainName} expire?`;
        const expirationDate = new Date(rdapData.expires);
        const now = new Date();
        const daysUntilExpiration = Math.ceil((expirationDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

        let answer;
        if (daysUntilExpiration < 0) {
            answer = `${domainName} expired on ${expirationDate.toLocaleDateString()}`;
        } else if (daysUntilExpiration <= 30) {
            answer = `${domainName} expires in ${daysUntilExpiration} days on ${expirationDate.toLocaleDateString()}`;
        } else {
            answer = `${domainName} expires on ${expirationDate.toLocaleDateString()}`;
        }
        faqItems.push({ question, answer });
    }

    // Domain Status
    if (rdapData.status && rdapData.status.length > 0) {
        const question = `What is the current status of ${domainName}?`;
        const answer = `${domainName} has the following status: ${rdapData.status.join(', ')}`;
        faqItems.push({ question, answer });
    }

    // Registrar Information
    if (rdapData.registrar) {
        const question = `Who is the registrar for ${domainName}?`;
        const answer = `${domainName} is registered with ${rdapData.registrar}`;
        faqItems.push({ question, answer });
    }

    // Nameservers
    if (rdapData.nameservers && rdapData.nameservers.length > 0) {
        const question = `What nameservers does ${domainName} use?`;
        const answer = `${domainName} uses the following nameservers: ${rdapData.nameservers.join(', ')}`;
        faqItems.push({ question, answer });
    }

    if (rdapData.dnssecEnabled != null) {
        const question = `Does the registry report a signed delegation for ${domainName}?`;
        const answer = rdapData.dnssecEnabled
            ? `The registry reports a signed delegation for ${domainName}`
            : `The registry reports no signed delegation for ${domainName}`;
        faqItems.push({ question, answer });
    }

    // Last Update
    if (rdapData.updated) {
        const question = `When was ${domainName} last updated?`;
        const answer = `${domainName} was last updated on ${new Date(rdapData.updated).toLocaleDateString()}`;
        faqItems.push({ question, answer });
    }

    // Only return FAQ JSON-LD if we have questions
    if (faqItems.length === 0) return null;

    return buildFaqSchema(faqItems);
}

export function generateServerFaqJsonLd(domain: string, info: ServerInfo | null): FaqPage | null {
    if (!info || !domain) return null;
    return buildFaqSchema([
        { question: 'What HTTP status was observed for ' + domain + '?',
          answer: 'The final response returned HTTP ' + info.status + '.' },
        { question: 'How long did the final request take for ' + domain + '?',
          answer: 'The LDNS server measured ' + info.responseTime + ' ms for this request.' }
    ]);
}

// ─── Per-Record-Type FAQ Generators (for SEO pages) ────────────────

export function generateMxFaqJsonLd(domainName: string, mxRecords: DnsRecordResult[]): FaqPage | null {
    if (!domainName) return null;
    return buildFaqSchema([{
        question: `Which MX records were found for ${domainName}?`,
        answer: [mxExplanation[mxStatus(mxRecords)], ...mxRecords.map(r => r.data)].join(' ')
    }, {
        question: 'How do mail servers use MX priority?',
        answer: 'Senders try mail exchangers with lower priority numbers first.'
    }]);
}

export function generateNsFaqJsonLd(domainName: string, nsRecords: DnsRecordResult[]): FaqPage | null {
    if (!domainName) return null;
    return buildFaqSchema([{
        question: `Which nameserver records did the resolver return for ${domainName}?`,
        answer: nsRecords.length
            ? nsRecords.map(r => r.data).join(', ')
            : `The resolver returned no NS records for ${domainName}. A host can use its parent zone’s nameservers.`
    }, {
        question: 'What are authoritative nameservers?',
        answer: 'These servers publish the DNS records for a zone. Their names may suggest the DNS provider, but custom names are possible.'
    }]);
}

export function generateARecordFaqJsonLd(domainName: string, aRecords: DnsRecordResult[]): FaqPage | null {
    if (!domainName) return null;
    return buildFaqSchema([{
        question: `Which IPv4 addresses did the resolver return for ${domainName}?`,
        answer: aRecords.length
            ? `${domainName} resolved to ${aRecords.length > 1 ? 'multiple IPv4 addresses' : 'one IPv4 address'}. ${aRecords.map(r => r.data).join(', ')}`
            : `The resolver returned no A records for ${domainName}.`
    }, {
        question: 'What is an A record?',
        answer: 'Each A record supplies one IPv4 address. An address can route traffic to more than one server.'
    }]);
}

export function generateTxtFaqJsonLd(domainName: string, txtRecords: DnsRecordResult[]): FaqPage | null {
    if (!domainName) return null;
    const faqItems: FaqItem[] = [];

    faqItems.push({
        question: `What TXT records does ${domainName} have?`,
        answer: txtRecords.length > 0
            ? `${domainName} has ${txtRecords.length} TXT record${txtRecords.length > 1 ? 's' : ''}.`
            : `No TXT records were found for ${domainName}.`
    });

    if (txtRecords.length > 0) {
        const hasSPF = txtRecords.some(r => r.data?.includes('v=spf1'));
        faqItems.push({
            question: `Does ${domainName} have an SPF record?`,
            answer: hasSPF
                ? `Yes, ${domainName} has an SPF (Sender Policy Framework) record configured in its TXT records for email authentication.`
                : `No SPF record was found in ${domainName}'s TXT records.`
        });
    }

    faqItems.push({
        question: 'What are TXT records used for?',
        answer: 'TXT records store text data in DNS and are used for email authentication (SPF, DKIM, DMARC), domain ownership verification (Google, Microsoft, Facebook), and other application-specific purposes.'
    });

    if (faqItems.length === 0) return null;
    return buildFaqSchema(faqItems);
}

export function generateSpfFaqJsonLd(domainName: string, data: Pick<EmailData, 'spf'> | null): FaqPage | null {
    if (!domainName || !data) return null;
    return buildFaqSchema([{
        question: `What SPF record was found for ${domainName}?`,
        answer: data.spf.length > 1 ? 'Multiple SPF records cause an SPF permanent error.'
            : data.spf[0]?.data ?? `${domainName} does not have a published SPF record.`
    }, {
        question: 'Does a failed SPF check cause rejection?',
        answer: 'Receivers decide how to handle failures. A message can also pass DMARC through an aligned DKIM signature.'
    }]);
}

export function generateDmarcFaqJsonLd(domainName: string, data: DmarcLookup | null): FaqPage | null {
    if (!domainName || !data) return null;
    return buildFaqSchema([{
        question: `What DMARC policy was found for ${domainName}?`,
        answer: data.dmarc.length === 1 ? `Published at _dmarc.${data.dmarcSource ?? domainName}. ${data.dmarc[0].data}`
            : data.dmarcConflicts.length ? 'Multiple DMARC records at the same name are discarded.'
            : 'No policy found at this domain or its checked parents.'
    }, {
        question: 'What does a DMARC policy do?',
        answer: 'It requests how receivers handle messages when neither SPF nor DKIM passes with a domain aligned to the From address.'
    }]);
}

export function generateIpFaqJsonLd(domainName: string, aRecords: DnsRecordResult[], aaaaRecords: DnsRecordResult[]): FaqPage | null {
    if (!domainName) return null;
    return buildFaqSchema([
        { question: 'Which IPv4 addresses did the resolver return for ' + domainName + '?',
          answer: aRecords.map(r => r.data).join(', ') || 'No A records were returned.' },
        { question: 'Which IPv6 addresses did the resolver return for ' + domainName + '?',
          answer: aaaaRecords.map(r => r.data).join(', ') || 'No AAAA records were returned.' }
    ]);
}

// ─── Existing FAQ Generators ───────────────────────────────────────

export function generateSecurityFaqJsonLd(domainName: string, securityData: SecurityData | null): FaqPage | null {
    if (!securityData || !domainName) return null;

    const faqItems: FaqItem[] = [];

    // Overall Security Grade
    if (securityData.overall?.grade) {
        const question = `What is the security grade for ${domainName}?`;
        const answer = `${domainName} has a security grade of ${securityData.overall.grade}`;
        faqItems.push({ question, answer });
    }

    // SSL/TLS Security
    if (securityData.ssl) {
        const sslQuestion = `Does ${domainName} have SSL/TLS security configured?`;
        const sslAnswer = securityData.ssl.enabled
            ? `Yes, ${domainName} has SSL/TLS security enabled${securityData.ssl.hasCAA ? ' with CAA records for certificate control' : ''}`
            : `SSL/TLS security indicators were not detected for ${domainName}`;
        faqItems.push({ question: sslQuestion, answer: sslAnswer });
    }

    // Email Security
    if (securityData.email) {
        const emailQuestion = `Is email security configured for ${domainName}?`;
        let emailAnswer = "Email security configuration for " + domainName + ":";
        if (securityData.email.mx) emailAnswer += " MX records present.";
        if (securityData.email.spf) emailAnswer += " SPF configured.";
        if (securityData.email.dmarc) emailAnswer += " DMARC configured.";
        if (!securityData.email.mx && !securityData.email.spf && !securityData.email.dmarc) {
            emailAnswer = `Email security is not fully configured for ${domainName}`;
        }
        faqItems.push({ question: emailQuestion, answer: emailAnswer });
    }

    // Domain Reputation
    if (securityData.reputation) {
        const reputationQuestion = `Is ${domainName} safe to visit?`;
        const reputationAnswer = securityData.reputation.overall.status === 'clean'
            ? `${domainName} has a clean reputation with no known security threats`
            : securityData.reputation.overall.status === 'malicious'
            ? `Warning: ${domainName} has been flagged as potentially malicious`
            : `The reputation status of ${domainName} could not be fully determined`;
        faqItems.push({ question: reputationQuestion, answer: reputationAnswer });
    }

    // Security Recommendations
    if (securityData.recommendations && securityData.recommendations.length > 0) {
        const recommendationsQuestion = `What security improvements are recommended for ${domainName}?`;
        const recommendationsAnswer = `${domainName} has ${securityData.recommendations.length} security recommendation${securityData.recommendations.length > 1 ? 's' : ''} to improve its security posture`;
        faqItems.push({ question: recommendationsQuestion, answer: recommendationsAnswer });
    }

    // Subdomain Discovery
    if (securityData.subdomainDiscovery) {
        const subdomainQuestion = `What subdomains have been discovered for ${domainName}?`;
        let subdomainAnswer;
        
        if (securityData.subdomainDiscovery.error) {
            subdomainAnswer = `Subdomain discovery could not be completed: ${securityData.subdomainDiscovery.error}`;
        } else if (securityData.subdomainDiscovery.subdomains && securityData.subdomainDiscovery.subdomains.length > 0) {
            const count = securityData.subdomainDiscovery.subdomains.length;
            subdomainAnswer = `${count} subdomain${count === 1 ? ' has' : 's have'} been discovered for ${domainName} through Certificate Transparency logs`;
        } else {
            subdomainAnswer = `No additional subdomains were discovered for ${domainName} in Certificate Transparency logs`;
        }
        
        faqItems.push({ question: subdomainQuestion, answer: subdomainAnswer });
    }

    // Only return FAQ JSON-LD if we have questions
    if (faqItems.length === 0) return null;

    return buildFaqSchema(faqItems);
}
