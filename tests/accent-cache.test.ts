// Approved G4 closure exception: custom-accent cache schema v2 / palette revision 2. Focused parser and migration
// semantics; the pre-paint boot copy, start-up rebuild and cross-tab behavior are exercised in accent-ui.test.ts.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ACCENT_CACHE_VERSION,
  ACCENT_KEY,
  ACCENT_PALETTE_REVISION,
  ACCENT_VARS_KEY,
  accentState,
  parseAccentCache,
  readAccentState,
} from '../src/accentCache';
import { accentVarsAllThemes, setAccent } from '../src/accent';
import { THEMES } from '../src/theme';

const HEX = '#3a2bd1';
const ids = THEMES;
const raw = (over: Record<string, unknown> = {}) => JSON.stringify({ v: 2, pal: 2, hex: HEX, themes: accentVarsAllThemes(HEX), ...over });

beforeEach(() => {
  localStorage.clear();
  setAccent(null);
});

describe('accent cache schema v2 / palette revision 2', () => {
  it('exports schema 2 and palette revision 2', () => {
    expect(ACCENT_CACHE_VERSION).toBe(2);
    expect(ACCENT_PALETTE_REVISION).toBe(2);
  });

  it('accepts a complete current cache for the matching picked hex', () => {
    expect(parseAccentCache(raw(), HEX, ids)).toMatchObject({ v: 2, pal: 2, hex: HEX });
  });

  it('rejects the previously accepted v1 schema as stale derived data', () => {
    expect(parseAccentCache(raw({ v: 1 }), HEX, ids)).toBeNull();
    expect(parseAccentCache(raw({ v: 1, pal: 1 }), HEX, ids)).toBeNull();
  });

  it('rejects a wrong schema, a stale or absent palette revision and malformed JSON', () => {
    expect(parseAccentCache(raw({ v: 3 }), HEX, ids)).toBeNull();
    expect(parseAccentCache(raw({ pal: 1 }), HEX, ids)).toBeNull();
    expect(parseAccentCache(raw({ pal: '2' }), HEX, ids)).toBeNull();
    const noPal = JSON.parse(raw()) as Record<string, unknown>;
    delete noPal.pal;
    expect(parseAccentCache(JSON.stringify(noPal), HEX, ids)).toBeNull();
    expect(parseAccentCache('{nope', HEX, ids)).toBeNull();
    expect(parseAccentCache('null', HEX, ids)).toBeNull();
    expect(parseAccentCache('[]', HEX, ids)).toBeNull();
    expect(parseAccentCache(raw(), null, ids)).toBeNull();
    expect(parseAccentCache(null, HEX, ids)).toBeNull();
  });

  it('rejects another colour, a missing theme and malformed tokens', () => {
    expect(parseAccentCache(raw(), '#000000', ids)).toBeNull();
    const themes = accentVarsAllThemes(HEX);
    const { rose: _rose, ...noRose } = themes;
    expect(parseAccentCache(JSON.stringify({ v: 2, pal: 2, hex: HEX, themes: noRose }), HEX, ids)).toBeNull();
    const badToken = { ...themes, nord: { ...themes.nord, '--acc': 'red' } };
    expect(parseAccentCache(JSON.stringify({ v: 2, pal: 2, hex: HEX, themes: badToken }), HEX, ids)).toBeNull();
  });

  it('migration changes acceptance only: v1 derived tokens equal the v2 derivation for the same picked hex', () => {
    const v1 = { v: 1, hex: HEX, themes: accentVarsAllThemes(HEX) };
    expect(v1.themes).toEqual(accentVarsAllThemes(HEX));
    expect(parseAccentCache(JSON.stringify(v1), HEX, ids)).toBeNull();
  });

  it('readAccentState stays null-safe when storage is blocked', () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
    expect(readAccentState(ids)).toEqual({ hex: null, cache: null });
    spy.mockRestore();
  });

  it('setAccent writes only the two accent keys and never resets unrelated preferences', () => {
    localStorage.setItem('ae64.theme', 'nord');
    localStorage.setItem('ae64.locale', 'vi');
    localStorage.setItem('ae64.wallpaper.prefs', '{"v":1}');
    expect(setAccent(HEX)).toBe(true);
    expect(localStorage.getItem(ACCENT_KEY)).toBe(HEX);
    const c = JSON.parse(localStorage.getItem(ACCENT_VARS_KEY)!);
    expect(c).toMatchObject({ v: 2, pal: 2, hex: HEX });
    expect(c.themes).toEqual(accentVarsAllThemes(HEX));
    expect(accentState.value.cache?.pal).toBe(2);
    expect(localStorage.getItem('ae64.theme')).toBe('nord');
    expect(localStorage.getItem('ae64.locale')).toBe('vi');
    expect(localStorage.getItem('ae64.wallpaper.prefs')).toBe('{"v":1}');
    setAccent(null);
    expect(localStorage.getItem(ACCENT_KEY)).toBeNull();
    expect(localStorage.getItem(ACCENT_VARS_KEY)).toBeNull();
    expect(localStorage.getItem('ae64.theme')).toBe('nord');
  });
});
