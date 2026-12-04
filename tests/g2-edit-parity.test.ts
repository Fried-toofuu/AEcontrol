import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { flushPromises, type VueWrapper } from '@vue/test-utils';
import { MockTransport, PHYSICAL_KEYS } from '../src/protocol';
import { useDeviceStore } from '../src/stores/device';
import { useSelectionStore } from '../src/stores/selection';
import { pickEdit, usePerformanceStore } from '../src/stores/performance';
import { useHistoryStore } from '../src/stores/history';
import { useSyncStore } from '../src/stores/sync';
import { useSettingsStore } from '../src/stores/settings';
import { clearTuningSnapshots } from '../src/stores/tuning';
import { locale } from '../src/i18n/locale';
import { t } from '../src/i18n/vi';
import { mountAt } from './mountPerformance';

vi.setConfig({ testTimeout: 60000 });
const Q = PHYSICAL_KEYS.find((key) => key.name === 'Q')!;
const W = PHYSICAL_KEYS.find((key) => key.name === 'W')!;
let wrapper: VueWrapper | undefined;
const settle = async () => { for (let i = 0; i < 5; i++) await flushPromises(); };
afterEach(async () => {
  await useSyncStore().flush();
  wrapper?.unmount();
  wrapper = undefined;
  await useDeviceStore().disconnect();
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  locale.value = 'vi';
});

async function run(surface: 'quick' | 'travel') {
  const pinia = createPinia();
  setActivePinia(pinia);
  clearTuningSnapshots();
  localStorage.clear();
  locale.value = 'en';
  vi.stubGlobal('ResizeObserver', class {
    constructor(private callback: (entries: unknown[]) => void) {}
    observe() { this.callback([{ contentRect: { width: 900 } }]); }
    unobserve() {} disconnect() {}
  });
  const device = useDeviceStore();
  await device.connectDemo('max');
  const mock = device.transport as MockTransport;
  const perf = usePerformanceStore();
  await perf.load();
  await mock.setPerformance(Q, { ...perf.values[Q.id], mode: 0, normalPress: 0.7, normalRelease: 0.7, rtFirstTouch: 1.6 });
  await mock.setPerformance(W, { ...perf.values[W.id], mode: 1, normalPress: 1, normalRelease: 1, rtFirstTouch: 1.2, rtPress: 0.8, rtRelease: 0.3 });
  await perf.load(true);
  await useSettingsStore().load();
  useSelectionStore().selectMany([Q.id, W.id]);
  const unselected = structuredClone(pickEdit(perf.values[PHYSICAL_KEYS[0].id]));
  const history = useHistoryStore();
  history.clear();
  const writes = vi.spyOn(mock, 'setPerformance');
  const reads = vi.spyOn(mock, 'getPerformance');
  const traces: unknown[] = [];
  let view: 'actuation' | 'rt' = 'actuation';
  async function show(workspace: 'actuation' | 'rt') {
    if (wrapper && (surface === 'quick' || view === workspace)) return;
    wrapper?.unmount();
    document.body.innerHTML = '';
    view = workspace;
    ({ w: wrapper } = await mountAt(surface === 'quick' ? '/overview' : '/performance?tab=travel', { plugins: [pinia], workspace }));
    await settle();
  }
  async function input(label: string, value: string, step = false) {
    const field = document.body.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`);
    expect(field, `${surface} ${label}`).not.toBeNull();
    expect(field!.disabled).toBe(false);
    if (step) {
      field!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }));
    } else {
      field!.value = value;
      field!.dispatchEvent(new Event('input'));
      field!.dispatchEvent(new Event('blur'));
    }
    await settle();
  }
  async function click(selector: string) {
    const control = document.body.querySelector<HTMLButtonElement>(selector);
    expect(control, `${surface} ${selector}`).not.toBeNull();
    expect(control!.disabled).toBe(false);
    control!.click();
    await settle();
  }
  async function capture(name: string, action: () => void | Promise<void>) {
    writes.mockClear();
    reads.mockClear();
    await action();
    await useSyncStore().flush();
    await settle();
    const packets = writes.mock.calls.map(([position, record]) => ({ position: { row: position.row, col: position.col }, record: { ...record } }));
    const verification = reads.mock.calls.map(([position]) => ({ row: position.row, col: position.col }));
    expect(packets.length, `${surface} ${name} must write`).toBeGreaterThan(0);
    expect(verification).toEqual(packets.map((packet) => packet.position));
    expect(packets.every((packet) => [Q, W].some((key) => key.row === packet.position.row && key.col === packet.position.col))).toBe(true);
    const readback = await Promise.all([mock.getPerformance(Q), mock.getPerformance(W)]);
    readback.forEach((record, index) => {
      const current = pickEdit(perf.values[[Q.id, W.id][index]]);
      const actual = pickEdit(record);
      for (const field of Object.keys(current) as (keyof typeof current)[]) expect(actual[field]).toBeCloseTo(current[field], 3);
    });
    expect(pickEdit(perf.values[PHYSICAL_KEYS[0].id])).toEqual(unselected);
    traces.push({ name, packets, verification, readback, canUndo: history.canUndo, canRedo: history.canRedo });
  }
  await show('actuation');
  await capture('mixed relative actuation', () => input(t('perf.actuation'), '', true));
  expect(perf.values[Q.id].normalPress).toBeCloseTo(0.701, 3);
  expect(perf.values[W.id].rtFirstTouch).toBeCloseTo(1.201, 3);
  await capture('undo', () => { history.undo(); });
  expect(perf.values[Q.id].normalPress).toBeCloseTo(0.7, 3);
  expect(perf.values[W.id].rtFirstTouch).toBeCloseTo(1.2, 3);
  await capture('redo', () => { history.redo(); });
  expect(perf.values[W.id].rtFirstTouch).toBeCloseTo(1.201, 3);
  await capture('absolute actuation', () => input(t('perf.actuation'), '1.4'));
  expect(perf.values[Q.id].normalPress).toBeCloseTo(1.4, 3);
  expect(perf.values[W.id].rtFirstTouch).toBeCloseTo(1.4, 3);
  await show('rt');
  const enable = surface === 'quick' ? '.qk-panel--rt .card__actions [role="switch"]' : '.c-mode [role="switch"]';
  await capture('RT disable mixed family', () => click(enable));
  expect([perf.values[Q.id].mode, perf.values[W.id].mode]).toEqual([0, 0]);
  await capture('RT enable', () => click(enable));
  expect([perf.values[Q.id].mode, perf.values[W.id].mode]).toEqual([1, 1]);
  await capture('separate press sensitivity', () => input(t('perf.rtPress'), '0.65'));
  expect(perf.values[W.id].rtRelease).toBeCloseTo(0.3, 3);
  await capture('separate release sensitivity', () => input(t('perf.rtRelease'), '0.25'));
  expect(perf.values[W.id].rtPress).toBeCloseTo(0.65, 3);
  await capture('relative press sensitivity', () => input(t('perf.rtPress'), '', true));
  expect(perf.values[W.id].rtPress).toBeCloseTo(0.651, 3);
  await capture('relative release sensitivity', () => input(t('perf.rtRelease'), '', true));
  expect(perf.values[W.id].rtRelease).toBeCloseTo(0.251, 3);
  const continuous = surface === 'quick' ? '.qk-row--sub [role="switch"]' : '.c-cont [role="switch"]';
  await capture('continuous off', () => click(continuous));
  expect([perf.values[Q.id].mode, perf.values[W.id].mode]).toEqual([2, 2]);
  await capture('continuous on', () => click(continuous));
  expect([perf.values[Q.id].mode, perf.values[W.id].mode]).toEqual([1, 1]);
  await click(surface === 'quick' ? '.qk-panel--rt .qk-row [role="switch"]' : '.c-rt .link');
  await capture('linked sensitivity', () => input(t('perf.rtPress'), '0.45'));
  expect(perf.values[W.id].rtPress).toBeCloseTo(0.45, 3);
  expect(perf.values[W.id].rtRelease).toBeCloseTo(0.45, 3);
  await show('actuation');
  await capture('top deadzone', () => input(t('perf.deadTop'), '0.2'));
  expect(perf.values[W.id].pressDeadStroke).toBeCloseTo(0.2, 3);
  await capture('bottom deadzone', () => input(t('perf.deadBottom'), '0.15'));
  expect(perf.values[W.id].releaseDeadStroke).toBeCloseTo(0.15, 3);
  await capture('relative deadzone', () => input(t('perf.deadTop'), '', true));
  expect(perf.values[W.id].pressDeadStroke).toBeCloseTo(0.201, 3);
  wrapper?.unmount();
  wrapper = undefined;
  document.body.innerHTML = '';
  await device.disconnect();
  vi.restoreAllMocks();
  return traces;
}

describe('Quick and Travel real editor operation parity', () => {
  it('writes equivalent scoped mock operations with verified readback for mixed actuation, history, RT and deadzones', async () => {
    const quick = await run('quick');
    const travel = await run('travel');
    expect(quick).toHaveLength(16);
    expect(travel).toEqual(quick);
  });
});
