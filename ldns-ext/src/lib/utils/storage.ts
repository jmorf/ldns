import type { RecentSearch, DnsEndpoint, Theme, Settings } from '@ldns/core/types';
import { MAX_RECENT_SEARCHES } from '@ldns/core/constants';

const STORAGE_KEYS = {
  RECENT_SEARCHES: 'ldns_recent_searches',
  ENDPOINT: 'ldns_endpoint',
  THEME: 'ldns_theme',
  SETTINGS: 'ldns_settings',
  // First-run banner shown in the popup nudging users to try side-panel mode.
  // Set to true when the user explicitly dismisses the banner, never reshown.
  SIDEBAR_TIP_SEEN: 'ldns_sidebar_tip_seen',
  // Usage counters + review-prompt state, see the review-prompt section below.
  INSTALLED_AT: 'ldns_installed_at',
  LOOKUP_COUNT: 'ldns_lookup_count',
  REVIEW_PROMPT: 'ldns_review_prompt'
} as const;

export const DEFAULT_SETTINGS: Settings = {
  // Cosmetic / UX preferences default to ON.
  funMessages: true,
  grain: true,
  sidePanelMode: false
};

// Browser storage can be shared with regular windows.
function isPrivateWindow(): boolean {
  return globalThis.chrome?.extension?.inIncognitoContext === true;
}

export async function getRecentSearches(): Promise<RecentSearch[]> {
  if (isPrivateWindow()) return [];
  try {
    const result = await chrome.storage.local.get(STORAGE_KEYS.RECENT_SEARCHES);
    const stored = result[STORAGE_KEYS.RECENT_SEARCHES];
    // Validate the stored shape, corrupt data must not reach the UI, where a
    // non-string domain would blow up click handlers.
    if (!Array.isArray(stored)) return [];
    return stored.filter(
      (s): s is RecentSearch =>
        !!s && typeof s === 'object' && typeof s.domain === 'string' && typeof s.timestamp === 'number'
    );
  } catch {
    return [];
  }
}

export function saveRecentSearch(domain: string, searches: RecentSearch[]): RecentSearch[] {
  if (isPrivateWindow()) return [];
  const filtered = searches.filter((s) => s.domain !== domain);
  const updated = [{ domain, timestamp: Date.now() }, ...filtered].slice(0, MAX_RECENT_SEARCHES);
  void chrome.storage.local.set({ [STORAGE_KEYS.RECENT_SEARCHES]: updated }).catch(() => {});
  return updated;
}

export async function clearRecentSearches(): Promise<void> {
  if (isPrivateWindow()) return;
  await Promise.allSettled([
    chrome.storage.local.remove(STORAGE_KEYS.RECENT_SEARCHES),
    sessionStorage()?.remove(SESSION_KEY)
  ]);
}

export async function getEndpointPreference(): Promise<DnsEndpoint> {
  try {
    const result = await chrome.storage.local.get(STORAGE_KEYS.ENDPOINT);
    const endpoint = result[STORAGE_KEYS.ENDPOINT];
    if (endpoint === 'cloudflare' || endpoint === 'google' || endpoint === 'dns-sb') {
      return endpoint;
    }
    return 'cloudflare';
  } catch {
    return 'cloudflare';
  }
}

export async function setEndpointPreference(endpoint: DnsEndpoint): Promise<void> {
  try {
    await chrome.storage.local.set({ [STORAGE_KEYS.ENDPOINT]: endpoint });
  } catch {
    /* noop */
  }
}

export async function getThemePreference(): Promise<Theme> {
  try {
    const result = await chrome.storage.local.get(STORAGE_KEYS.THEME);
    const value = result[STORAGE_KEYS.THEME];
    if (value === 'dark' || value === 'light' || value === 'system') return value;
    return 'system';
  } catch {
    return 'system';
  }
}

export async function setThemePreference(theme: Theme): Promise<void> {
  try {
    await chrome.storage.local.set({ [STORAGE_KEYS.THEME]: theme });
  } catch {
    /* noop */
  }
}

export async function getSettings(): Promise<Settings> {
  try {
    const result = await chrome.storage.local.get(STORAGE_KEYS.SETTINGS);
    return { ...DEFAULT_SETTINGS, ...(result[STORAGE_KEYS.SETTINGS] || {}) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function setSettings(settings: Settings): Promise<void> {
  try {
    await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: settings });
  } catch {
    /* noop */
  }
}

// ─── Sidebar-tip dismissal flag ─────────────────────────────────────

export async function getSidebarTipSeen(): Promise<boolean> {
  try {
    const result = await chrome.storage.local.get(STORAGE_KEYS.SIDEBAR_TIP_SEEN);
    return result[STORAGE_KEYS.SIDEBAR_TIP_SEEN] === true;
  } catch {
    return false;
  }
}

export async function setSidebarTipSeen(): Promise<void> {
  try {
    await chrome.storage.local.set({ [STORAGE_KEYS.SIDEBAR_TIP_SEEN]: true });
  } catch {
    /* noop */
  }
}

// ─── In-memory query cache (popup-session only) ─────────────────────

interface CacheEntry<T> {
  value: T;
  at: number;
}

// A side panel can stay open for hours and see many different hosts.
const MAX_CACHE_ENTRIES = 128;
const memCache = new Map<string, CacheEntry<unknown>>();

export function cacheGet<T>(key: string, ttlMs: number): T | null {
  const entry = memCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.at > ttlMs) {
    memCache.delete(key);
    return null;
  }
  return entry.value as T;
}

export function cacheSet<T>(key: string, value: T): void {
  memCache.delete(key);
  if (memCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = memCache.keys().next().value;
    if (oldest !== undefined) memCache.delete(oldest);
  }
  memCache.set(key, { value, at: Date.now() });
}

// ─── Session cache (chrome.storage.session) ─────────────────────────
// Survives popup close/reopen within the same browser session. Falls back
// to no-op if the runtime doesn't expose `session` (rare).

const SESSION_KEY = 'ldns_session_cache';

interface SessionCache {
  domain: string;
  endpoint: DnsEndpoint;
  at: number;
  /**
   * Domain of the tab that was active when this was saved. On restore we
   * compare it with the current tab: if they differ the user has navigated
   * since, and the tab they are actually looking at wins over the stale
   * session.
   */
  tabDomain?: string;
}

function sessionStorage(): chrome.storage.StorageArea | null {
  if (isPrivateWindow()) return null;
  // chrome.storage.session is MV3-only; guard for older Firefox builds.
  return (chrome.storage as { session?: chrome.storage.StorageArea }).session ?? null;
}

export async function rememberSession(
  domain: string,
  endpoint: DnsEndpoint,
  tabDomain?: string
): Promise<void> {
  const area = sessionStorage();
  if (!area) return;
  try {
    await area.set({
      [SESSION_KEY]: { domain, endpoint, at: Date.now(), tabDomain } satisfies SessionCache
    });
  } catch {
    /* noop */
  }
}

export async function recallSession(maxAgeMs: number): Promise<SessionCache | null> {
  const area = sessionStorage();
  if (!area) return null;
  try {
    const result = await area.get(SESSION_KEY);
    const cached = result[SESSION_KEY] as SessionCache | undefined;
    if (!cached) return null;
    if (Date.now() - cached.at > maxAgeMs) return null;
    return cached;
  } catch {
    return null;
  }
}

// ─── Review prompt ──────────────────────────────────────────────────
//
// Asks established users to rate the extension or send feedback. The rules
// exist to make it respectful rather than nagging:
//
//   - only after ENGAGED_LOOKUPS successful lookups AND ENGAGED_DAYS since
//     install, so it never greets a new user;
//   - "Later" snoozes it for SNOOZE_DAYS, and after MAX_LATERS snoozes it
//     gives up forever, silence is an answer;
//   - clicking either action (rate or feedback) retires it permanently.
//
// Deliberately NOT review-gated: the prompt never asks "do you like it?"
// and routes only happy users to the store. Chrome Web Store policy
// prohibits selectively soliciting reviews, so both actions are always
// offered together.

const ENGAGED_LOOKUPS = 10;
const ENGAGED_DAYS = 7;
const SNOOZE_DAYS = 14;
const MAX_LATERS = 3;

interface ReviewPromptState {
  done?: boolean;
  snoozeUntil?: number;
  laters?: number;
}

/** Count a successful lookup; stamps the install time on first use. */
export async function recordLookup(): Promise<void> {
  if (isPrivateWindow()) return;
  try {
    const cur = await chrome.storage.local.get([STORAGE_KEYS.LOOKUP_COUNT, STORAGE_KEYS.INSTALLED_AT]);
    const updates: Record<string, number> = {
      [STORAGE_KEYS.LOOKUP_COUNT]: (Number(cur[STORAGE_KEYS.LOOKUP_COUNT]) || 0) + 1
    };
    if (!cur[STORAGE_KEYS.INSTALLED_AT]) {
      updates[STORAGE_KEYS.INSTALLED_AT] = Date.now();
    }
    await chrome.storage.local.set(updates);
  } catch {
    /* noop */
  }
}

export async function shouldShowReviewPrompt(): Promise<boolean> {
  if (isPrivateWindow()) return false;
  try {
    const cur = await chrome.storage.local.get([
      STORAGE_KEYS.LOOKUP_COUNT,
      STORAGE_KEYS.INSTALLED_AT,
      STORAGE_KEYS.REVIEW_PROMPT
    ]);
    const state = (cur[STORAGE_KEYS.REVIEW_PROMPT] ?? {}) as ReviewPromptState;
    if (state.done) return false;
    if ((state.laters ?? 0) >= MAX_LATERS) return false;
    if (state.snoozeUntil && Date.now() < state.snoozeUntil) return false;

    const lookups = Number(cur[STORAGE_KEYS.LOOKUP_COUNT]) || 0;
    const installedAt = Number(cur[STORAGE_KEYS.INSTALLED_AT]) || 0;
    if (lookups < ENGAGED_LOOKUPS) return false;
    if (!installedAt || Date.now() - installedAt < ENGAGED_DAYS * 86_400_000) return false;
    return true;
  } catch {
    return false;
  }
}

/** "Later": snooze for a while; give up entirely after MAX_LATERS snoozes. */
export async function snoozeReviewPrompt(): Promise<void> {
  try {
    const cur = await chrome.storage.local.get(STORAGE_KEYS.REVIEW_PROMPT);
    const state = (cur[STORAGE_KEYS.REVIEW_PROMPT] ?? {}) as ReviewPromptState;
    await chrome.storage.local.set({
      [STORAGE_KEYS.REVIEW_PROMPT]: {
        ...state,
        laters: (state.laters ?? 0) + 1,
        snoozeUntil: Date.now() + SNOOZE_DAYS * 86_400_000
      } satisfies ReviewPromptState
    });
  } catch {
    /* noop */
  }
}

/** The user acted (rated or sent feedback): never ask again. */
export async function completeReviewPrompt(): Promise<void> {
  try {
    await chrome.storage.local.set({
      [STORAGE_KEYS.REVIEW_PROMPT]: { done: true } satisfies ReviewPromptState
    });
  } catch {
    /* noop */
  }
}
