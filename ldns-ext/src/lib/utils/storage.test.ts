import { afterEach, expect, it, vi } from 'vitest';
import {
  clearRecentSearches, getRecentSearches, recallSession, recordLookup,
  rememberSession, saveRecentSearch, shouldShowReviewPrompt
} from './storage';

afterEach(() => vi.unstubAllGlobals());

it('keeps private lookups and review counts out of shared browser storage', async () => {
  const area = { get: vi.fn(), set: vi.fn(), remove: vi.fn() };
  vi.stubGlobal('chrome', {
    extension: { inIncognitoContext: true },
    storage: { local: area, session: area }
  });

  expect(await getRecentSearches()).toEqual([]);
  expect(saveRecentSearch('private.example', [])).toEqual([]);
  await rememberSession('private.example', 'cloudflare', 'tab.example');
  expect(await recallSession(300_000)).toBeNull();
  await recordLookup();
  expect(await shouldShowReviewPrompt()).toBe(false);
  await clearRecentSearches();
  expect(area.get).not.toHaveBeenCalled();
  expect(area.set).not.toHaveBeenCalled();
  expect(area.remove).not.toHaveBeenCalled();
});

it.each([false, undefined])('preserves regular lookup storage with the private flag set to %s', async flag => {
  const regular = { domain: 'regular.example', timestamp: Date.now() };
  const saved = { domain: regular.domain, endpoint: 'google', at: Date.now(), tabDomain: 'tab.example' };
  const local = {
    get: vi.fn().mockResolvedValue({ ldns_recent_searches: [regular], ldns_lookup_count: 4 }),
    set: vi.fn().mockResolvedValue(undefined),
    remove: vi.fn()
  };
  const session = {
    get: vi.fn().mockResolvedValue({ ldns_session_cache: saved }),
    set: vi.fn(),
    remove: vi.fn()
  };
  vi.stubGlobal('chrome', {
    extension: flag === undefined ? undefined : { inIncognitoContext: flag },
    storage: { local, session }
  });

  const recent = await getRecentSearches();
  expect(recent).toEqual([regular]);
  const updated = saveRecentSearch('new.example', recent);
  expect(local.set).toHaveBeenCalledWith({ ldns_recent_searches: updated });
  expect(await recallSession(300_000)).toEqual(saved);
  await rememberSession('new.example', 'google', saved.tabDomain);
  expect(session.set).toHaveBeenCalledWith({
    ldns_session_cache: { ...saved, domain: 'new.example', at: expect.any(Number) }
  });
  await recordLookup();
  expect(local.set).toHaveBeenCalledWith(expect.objectContaining({ ldns_lookup_count: 5 }));
  await clearRecentSearches();
  expect(local.remove).toHaveBeenCalledWith('ldns_recent_searches');
  expect(session.remove).toHaveBeenCalledWith('ldns_session_cache');
});
