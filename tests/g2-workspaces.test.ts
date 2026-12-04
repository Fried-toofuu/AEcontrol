// G2 workspaces: the Quick Settings controlled-editor composition, the single performance owner, the empty-selection
// fallback, mixed values, edit parity with the Travel editor, deadzone clamping, undo/redo, and no writes on render,
// focus, hover, navigation, theme or locale changes. Demo/mock transports only.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import type { Pinia } from 'pinia';
import { flushPromises, mount } from '@vue/test-utils';
import type { VueWrapper } from '@vue/test-utils';
import { RouterView, createMemoryHistory, createRouter } from 'vue-router';
import type { Router } from 'vue-router';
import { MockTransport, PHYSICAL_KEYS } from '../src/protocol';
import { installPerfTabGuard, routes } from '../src/router';
import { useDeviceStore } from '../src/stores/device';
import { useSelectionStore } from '../src/stores/selection';
import { LIMITS, usePerformanceStore } from '../src/stores/performance';
import { useHistoryStore } from '../src/stores/history';
import { useSyncStore } from '../src/stores/sync';
import { useSettingsStore } from '../src/stores/settings';
import { clearTuningSnapshots } from '../src/stores/tuning';
import { setTheme } from '../src/theme';
import { locale } from '../src/i18n/locale';
import { t } from '../src/i18n/vi';

vi.setConfig({ testTimeout: 30000 });

const id = (n: string) => PHYSICAL_KEYS.find((k) => k.name === n)!.id;
const W = id('W');
const Q = id('Q');

let pinia: Pinia;
let w: VueWrapper | null = null;
let router: Router;

const settle = async (n = 8) => { for (let i = 0; i < n; i++) await flushPromises(); };

async function boot() {
  pinia = createPinia();
  setActivePinia(pinia);
  clearTuningSnapshots();
  localStorage.clear();
  locale.value = 'vi';
  vi.stubGlobal('ResizeObserver', class {
    constructor(private cb: (e: unknown[]) => void) {}
    observe() { this.cb([{ contentRect: { width: 900 } }]); }
    unobserve() {}
    disconnect() {}
  });
  const device = useDeviceStore();
  await device.connectDemo();
  const perf = usePerformanceStore();
  await perf.load();
  return { device, mock: device.transport as MockTransport, perf };
}

async function mountQuick() {
  const { device, mock, perf } = await boot();
  router = createRouter({ history: createMemoryHistory(), routes });
  installPerfTabGuard(router);
  await router.push('/overview');
  w = mount(RouterView, { global: { plugins: [router, pinia] }, attachTo: document.body });
  await vi.waitFor(() => {
    expect(usePerformanceStore().loading).toBe(false);
    expect(useSettingsStore().loading).toBe(false);
  }, { timeout: 15000, interval: 5 });
  await settle();
  return { w, device, mock, perf, router };
}

const actInput = () => document.body.querySelector<HTMLInputElement>(`.qk-panel--act input[aria-label="${t('perf.actuation')}"]`)!;
const deadInput = (label: string) => document.body.querySelector<HTMLInputElement>(`.qk-panel--dead input[aria-label="${label}"]`)!;
async function type(input: HTMLInputElement, value: string) {
  input.value = value;
  input.dispatchEvent(new Event('input'));
  input.dispatchEvent(new Event('blur'));
  await settle();
}

beforeEach(() => {
  setActivePinia(createPinia());
});
afterEach(async () => {
  await useSyncStore().flush().catch(() => undefined);
  w?.unmount();
  w = null;
  document.body.innerHTML = '';
  localStorage.clear();
  locale.value = 'vi';
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('G2-A Quick Settings composition', () => {
  it('one keyboard and the three controlled panels: Actuation, Rapid Trigger, Deadzones', async () => {
    const { w } = await mountQuick();
    expect(w.findAll('.kb')).toHaveLength(1);
    expect(w.find('.qk-panel--act .qk-act').exists()).toBe(true);
    expect(w.find('.qk-panel--rt [role="switch"]').exists()).toBe(true);
    expect(w.findAll('.qk-panel--dead .qk-field')).toHaveLength(2);
    // real controls, not specimens
    expect(actInput()).not.toBeNull();
    expect(document.body.querySelector('.qk-panel--act [role="slider"]')).not.toBeNull();
  });

  it('a Quick actuation edit is scoped to the selected key, one history entry and the same write as the Travel editor', async () => {
    const { mock, perf } = await mountQuick();
    const set = vi.spyOn(mock, 'setPerformance');
    useSelectionStore().select(W);
    await settle();
    expect(document.body.querySelector('.c-act')).toBeNull(); // no TravelTab mounted wholesale
    await type(actInput(), '1.4');
    await useSyncStore().flush();
    await settle();
    expect(perf.values[W].normalPress).toBeCloseTo(1.4, 3);
    expect(perf.values[Q].normalPress).not.toBeCloseTo(1.4, 3);
    expect(set).toHaveBeenCalledTimes(1);
    const quickCall = { pos: set.mock.calls[0][0], act: set.mock.calls[0][1].normalPress, rt: set.mock.calls[0][1].rtFirstTouch };
    expect(useHistoryStore().undoId).not.toBeNull();

    // the same edit through the Travel Actuation workspace writes the same packet
    w!.unmount();
    w = null;
    document.body.innerHTML = '';
    const travel = await import('./mountPerformance');
    const m = await travel.mountAt({ path: '/performance', query: { tab: 'travel' } }, { plugins: [pinia] });
    w = m.w;
    await settle();
    useSelectionStore().select(W);
    await settle();
    const travelSet = vi.spyOn(mock, 'setPerformance');
    const travelInput = document.body.querySelector<HTMLInputElement>(`.c-act input[aria-label="${t('perf.actuation')}"]`)!;
    await type(travelInput, '1.35');
    await useSyncStore().flush();
    await settle();
    expect(travelSet.mock.calls.length).toBeGreaterThanOrEqual(1);
    const last = travelSet.mock.calls[travelSet.mock.calls.length - 1];
    const travelCall = { pos: last[0], act: last[1].normalPress, rt: last[1].rtFirstTouch };
    // same shape and position; only the typed value differs
    expect(travelCall.pos).toEqual(quickCall.pos);
    expect(travelCall).toMatchObject({ act: expect.closeTo(1.35, 3), rt: expect.closeTo(1.35, 3) });
  });

  it('nothing selected edits every key as one history entry; a mixed selection shows the range and edits all of it', async () => {
    const { perf } = await mountQuick();
    const history = useHistoryStore();
    useSelectionStore().clear();
    await settle();
    const before = history.undoId;
    await type(actInput(), '0.5');
    expect(history.undoId).not.toBe(before);
    expect(Object.values(perf.values).every((p) => Math.abs(p.normalPress - 0.5) < 1e-6)).toBe(true);

    // mixed: two keys with different values show a range, and one edit sets both
    perf.values = {
      ...perf.values,
      [Q]: { ...perf.values[Q], normalPress: 1.2, rtFirstTouch: 1.2 },
      [W]: { ...perf.values[W], normalPress: 0.6, rtFirstTouch: 0.6 },
    };
    useSelectionStore().selectMany([Q, W]);
    await settle();
    expect(document.body.querySelector('.qk-mixed')).not.toBeNull();
    const entries = history.undoId;
    await type(actInput(), '0.9');
    expect(perf.values[Q].normalPress).toBeCloseTo(0.9, 3);
    expect(perf.values[W].normalPress).toBeCloseTo(0.9, 3);
    expect(history.undoId).not.toBe(entries);
    history.undo();
    await settle();
    expect(perf.values[Q].normalPress).toBeCloseTo(1.2, 3);
    expect(perf.values[W].normalPress).toBeCloseTo(0.6, 3);
  });

  it('Rapid Trigger enable and deadzone clamping stay within the existing limits', async () => {
    const { perf } = await mountQuick();
    useSelectionStore().select(W);
    await settle();
    // the demo profile ships all keys in Rapid Trigger
    const rt = document.body.querySelector<HTMLElement>('.qk-panel--rt [role="switch"]')!;
    expect(rt.getAttribute('aria-checked')).toBe('true');
    rt.click();
    await settle();
    expect(perf.values[W].mode).toBe(0);
    (document.body.querySelector<HTMLElement>('.qk-panel--rt [role="switch"]')!).click();
    await settle();
    expect(perf.values[W].mode).toBe(1);

    await type(deadInput(t('perf.deadTop')), '9');
    expect(perf.values[W].pressDeadStroke).toBeLessThanOrEqual(LIMITS.deadMax + 1e-9);
    await type(deadInput(t('perf.deadBottom')), '-1');
    expect(perf.values[W].releaseDeadStroke).toBeGreaterThanOrEqual(0);
  });

  it('renders, focus, hover, theme and locale changes send nothing; one performance owner reloads once per profile change', async () => {
    const { mock, device } = await mountQuick();
    const setters = vi.spyOn(mock, 'setPerformance');
    const setters3 = vi.spyOn(mock, 'setProfileName');
    const load = vi.spyOn(usePerformanceStore(), 'load');
    const key = document.body.querySelector<HTMLElement>(`.qk__board .kb__key[data-key="${W}"]`)!;
    (document.querySelector('.qk__board .kb') as HTMLElement).setPointerCapture = () => undefined; // jsdom lacks it
    key.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0 }));
    key.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, button: 0 }));
    key.dispatchEvent(new MouseEvent('pointerover', { bubbles: true }));
    key.focus();
    await settle();
    expect(useSelectionStore().ids).toEqual([W]);
    setTheme('light');
    locale.value = 'en';
    await settle();
    await new Promise((r) => setTimeout(r, 450)); // beyond the 350 ms synchronization debounce
    expect(setters).not.toHaveBeenCalled();
    expect(setters3).not.toHaveBeenCalled();
    // one owner: a profile change is one reload, no duplicate subscription
    load.mockClear();
    await device.switchProfile(1);
    await settle();
    expect(load.mock.calls.filter((c) => c[0] === true)).toHaveLength(1);
    locale.value = 'vi';
    setTheme('graphite');
  });

  it('suppresses every editor for an unknown-only selection without changing its firmware record', async () => {
    const { perf, mock, w } = await mountQuick();
    const record = { ...perf.values[W], mode: 99 as typeof perf.values[number]['mode'] };
    perf.values = { ...perf.values, [W]: record };
    useSelectionStore().select(W);
    const writes = vi.spyOn(mock, 'setPerformance');
    const before = useHistoryStore().undoId;
    await settle();
    expect(w.find('.qk__unknown').text()).toBe(t('perf.unknownModes', { n: 1 }));
    expect(w.find('.qk__scope').text()).toBe(t('qk.selected', { n: 1 }));
    expect(w.find('.qk__panels').exists()).toBe(false);
    expect(w.findAll('input')).toHaveLength(0);
    expect(w.findAll('[role="slider"]')).toHaveLength(0);
    expect(w.find('.qk-mixed').exists()).toBe(false);
    expect(perf.values[W]).toEqual(record);
    expect(useHistoryStore().undoId).toBe(before);
    await useSyncStore().flush();
    expect(writes).not.toHaveBeenCalled();
  });

  it('shows unavailable selected records without a fabricated numeric range or editor', async () => {
    const { perf, mock, w } = await mountQuick();
    perf.values = {};
    useSelectionStore().select(W);
    const writes = vi.spyOn(mock, 'setPerformance');
    await settle();
    expect(w.find('.qk__unavailable').text()).toContain(t('ov.notRead'));
    expect(w.find('.qk__loading').exists()).toBe(false);
    expect(w.text()).not.toContain(t('ov.reading'));
    expect(w.find('.qk__scope').text()).toBe(t('qk.selected', { n: 1 }));
    expect(w.find('.qk__panels').exists()).toBe(false);
    await useSyncStore().flush();
    expect(writes).not.toHaveBeenCalled();
  });

  it('a mixed known, unknown and unavailable scope edits only the known key and keeps read-only guards', async () => {
    const { perf, mock, device, w } = await mountQuick();
    const missing = PHYSICAL_KEYS.find((k) => k.name === 'E')!.id;
    const unknown = { ...perf.values[W], mode: 99 as typeof perf.values[number]['mode'] };
    const records = { ...perf.values, [W]: unknown };
    delete records[missing];
    perf.values = records;
    useSelectionStore().selectMany([Q, W, missing]);
    const writes = vi.spyOn(mock, 'setPerformance');
    await settle();
    expect(w.find('.qk__unknown').exists()).toBe(true);
    expect(w.find('.qk__unavailable').exists()).toBe(true);
    expect(w.find('.qk__scope').text()).toBe(t('qk.selected', { n: 3 }));
    expect(w.find('.qk__panels').exists()).toBe(true);
    await type(actInput(), '1.4');
    await useSyncStore().flush();
    expect(perf.values[Q].normalPress).toBeCloseTo(1.4, 3);
    expect(perf.values[W]).toEqual(unknown);
    expect(perf.values[missing]).toBeUndefined();
    expect(writes).toHaveBeenCalledTimes(1);
    expect(writes.mock.calls[0][0]).toMatchObject({ row: device.keys.find((k) => k.id === Q)!.row, col: device.keys.find((k) => k.id === Q)!.col });
    device.boardAllowed = false;
    await settle();
    expect(actInput().disabled).toBe(true);
    expect(w.findAll('[role="slider"]').every((slider) => slider.attributes('aria-disabled') === 'true')).toBe(true);
  });

  it('keeps the truthful read-only presentation on a board outside the write allow-list', async () => {
    pinia = createPinia();
    setActivePinia(pinia);
    localStorage.clear();
    vi.stubGlobal('ResizeObserver', class {
      constructor(private cb: (e: unknown[]) => void) {}
      observe() { this.cb([{ contentRect: { width: 900 } }]); }
      unobserve() {}
      disconnect() {}
    });
    const device = useDeviceStore();
    await device.connectDemo();
    device.boardAllowed = false;
    const perf = usePerformanceStore();
    await perf.load();
    router = createRouter({ history: createMemoryHistory(), routes });
    installPerfTabGuard(router);
    await router.push('/overview');
    w = mount(RouterView, { global: { plugins: [router, pinia] }, attachTo: document.body });
    await settle();
    expect(document.body.querySelector('.qk__ro')).not.toBeNull();
    expect(actInput().disabled).toBe(true);
  });
});
