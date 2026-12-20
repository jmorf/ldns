/**
 * SPF DNS-lookup budget evaluation.
 *
 * RFC 7208 §4.6.4 caps an SPF evaluation at **10 DNS-querying terms**:
 * `include`, `a`, `mx`, `ptr`, `exists`, and the `redirect` modifier. Exceed
 * it and a conforming receiver returns `permerror`, which most treat as an
 * SPF failure. This is one of the most common real-world email breakages and
 * it is completely invisible without walking the include tree, because each
 * `include:` can pull in a whole subtree you don't control (and providers
 * change theirs without telling you).
 *
 * Separately, RFC 7208 §4.6.4 limits "void lookups" (terms resolving to
 * NXDOMAIN or no records) to 2, usually a sign of a stale include.
 *
 * Estimate the maximum reachable cost. A receiver can stop at a match,
 * and some records depend on sender-specific macro expansion.
 */

import type { DnsEndpoint } from './types';
import { queryDns } from './dns-query';
import { isSpfRecord, spfTerms } from './parsers';

/** RFC 7208 §4.6.4. */
export const SPF_LOOKUP_LIMIT = 10;
export const SPF_VOID_LOOKUP_LIMIT = 2;

/**
 * Hard ceiling on DNS queries we'll actually issue while exploring. The RFC
 * limit is 10, but a record can reference far more than that. We keep
 * counting past the limit so the user learns how far over they are, while
 * refusing to spider forever on a pathological record.
 */
const MAX_QUERIES = 60;
const MAX_DEPTH = 12;

export interface SpfTreeNode {
  /** The term as written, e.g. `include:_spf.google.com` or `mx`. */
  term: string;
  /** Domain this term resolved against, when applicable. */
  target?: string;
  /** Nested includes/redirects. */
  children: SpfTreeNode[];
  /** True when the lookup returned nothing (counts toward the void limit). */
  void?: boolean;
  /** Set when this node was not explored (budget exhausted / loop). */
  note?: string;
}

export interface SpfEvaluation {
  /** DNS-querying terms counted, per RFC 7208 §4.6.4. */
  lookups: number;
  limit: number;
  /** True when the record would produce a permerror at a conforming receiver. */
  exceeded: boolean;
  voidLookups: number;
  voidLimit: number;
  voidExceeded: boolean;
  /** The include/redirect tree, for display. */
  tree: SpfTreeNode[];
  /** Domains that appeared more than once in their own subtree (SPF loop). */
  loops: string[];
  /** True if we stopped exploring early (record is pathologically large). */
  truncated: boolean;
  incomplete: boolean;
}

function isLookupTerm(term: string): boolean {
  const t = term.toLowerCase().replace(/^[+\-~?]/, '');
  if (t.startsWith('include:') || t.startsWith('exists:')) return true;
  if (t === 'a' || t.startsWith('a:') || t.startsWith('a/')) return true;
  if (t === 'mx' || t.startsWith('mx:') || t.startsWith('mx/')) return true;
  if (t === 'ptr' || t.startsWith('ptr:')) return true;
  return false;
}

function termTarget(term: string): string | undefined {
  const t = term.replace(/^[+\-~?]/, '');
  const colon = t.indexOf(':');
  if (colon === -1) return undefined;
  return t.slice(colon + 1).split('/')[0].toLowerCase();
}

/** Pull the SPF record out of a domain's TXT records, if present. */
async function fetchSpfRecord(
  domain: string,
  endpoint: DnsEndpoint,
  signal?: AbortSignal
): Promise<string | null> {
  const res = await queryDns(domain, ['TXT'], undefined, endpoint, signal);
  const txt = res.TXT ?? [];
  const spf = txt.filter((r) => isSpfRecord(r.data));
  if (spf.length > 1) throw new Error('Multiple SPF records');
  return spf[0]?.data.trim() ?? null;
}

/**
 * Walk a domain's SPF record and count the DNS-querying terms a receiver
 * would evaluate, following `include:` and `redirect=` exactly as one would.
 */
export async function evaluateSpf(
  domain: string,
  endpoint: DnsEndpoint = 'cloudflare',
  signal?: AbortSignal,
  rootRecord?: string | null
): Promise<SpfEvaluation> {
  let lookups = 0;
  let voidLookups = 0;
  let truncated = false;
  let incomplete = false;
  const loops: string[] = [];

  // Keep the term budget independent of the network cache. A repeated
  // include still counts every time it occurs, even if its TXT is reused.
  const queue: { node: SpfTreeNode; target: string; ancestry: string[] }[] = [];
  const records = new Map<string, Promise<string | null>>();
  function expand(record: string, ancestry: string[]): SpfTreeNode[] {
    const nodes: SpfTreeNode[] = [];
    for (const part of spfTerms(record)) {
      const lower = part.toLowerCase();
      const redirect = lower.startsWith('redirect=');
      if (!redirect && !isLookupTerm(part)) continue;
      const target = redirect ? lower.slice('redirect='.length) : termTarget(part);
      const node: SpfTreeNode = { term: part, target, children: [] };
      nodes.push(node);
      lookups++;

      if (!target || (!redirect && !/^[+\-~?]?include:/.test(lower))) continue;
      if (target.includes('%')) {
        node.note = 'sender-specific macro';
        incomplete = true;
      } else if (ancestry.includes(target)) {
        node.note = 'loop: already in this chain';
        if (!loops.includes(target)) loops.push(target);
      } else if (ancestry.length > MAX_DEPTH || queue.length >= MAX_QUERIES) {
        node.note = ancestry.length > MAX_DEPTH
          ? 'not explored (nesting too deep)' : 'not explored (query budget reached)';
        truncated = true;
      } else {
        queue.push({ node, target, ancestry });
      }
    }
    return nodes;
  }

  signal?.throwIfAborted();
  const root = rootRecord === undefined ? await fetchSpfRecord(domain, endpoint, signal) : rootRecord;
  const tree = root ? expand(root, [domain.toLowerCase()]) : [];

  // Fetch a bounded batch, then expand in source order so slow responses
  // never change which terms get the remaining budget.
  const concurrency = 10;
  for (let i = 0; i < queue.length;) {
    signal?.throwIfAborted();
    const batch = queue.slice(i, i + concurrency);
    i += batch.length;
    const results = await Promise.allSettled(batch.map(({ target }) => {
      if (!records.has(target)) records.set(target, fetchSpfRecord(target, endpoint, signal));
      return records.get(target)!;
    }));
    signal?.throwIfAborted();
    results.forEach((result, index) => {
      const { node, target, ancestry } = batch[index];
      if (result.status === 'rejected') {
        node.note = result.reason?.message === 'Multiple SPF records' ? 'multiple SPF records' : 'lookup failed';
        incomplete = true;
      } else if (!result.value) {
        node.void = true;
        voidLookups++;
      } else {
        node.children = expand(result.value, [...ancestry, target]);
      }
    });
  }

  return {
    lookups,
    limit: SPF_LOOKUP_LIMIT,
    exceeded: lookups > SPF_LOOKUP_LIMIT,
    voidLookups,
    voidLimit: SPF_VOID_LOOKUP_LIMIT,
    voidExceeded: voidLookups > SPF_VOID_LOOKUP_LIMIT,
    tree,
    loops,
    truncated,
    incomplete: incomplete || truncated || loops.length > 0 || voidLookups > 0
  };
}
