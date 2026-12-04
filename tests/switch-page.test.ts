import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, getActivePinia, setActivePinia } from 'pinia';
import { flushPromises, mount } from '@vue/test-utils';
import type { VueWrapper } from '@vue/test-utils';
import type { RouteLocationRaw } from 'vue-router';
import { MockTransport } from '../src/protocol';
import { mountAt, mountPerformance } from './mountPerformance';
import { findSwitch } from '../src/protocol/switches';
import { useSyncStore } from '../src/stores/sync';
import { useDeviceStore } from '../src/stores/device';
import { useSelectionStore } from '../src/stores/selection';
import { usePerformanceStore } from '../src/stores/performance';
import { useCalibrationStore } from '../src/stores/calibration';
import { groupKeys, identityOrder } from '../src/components/performance/switchGroups';
import { locale } from '../src/i18n/locale';
import Sidebar from '../src/components/shell/Sidebar.vue';
import { t } from '../src/i18n/vi';

let w: VueWrapper | null = null;
let sidebar: VueWrapper | null = null;

describe('Switch tab', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    locale.value = 'vi';
    vi.stubGlobal('ResizeObserver', class {
      constructor(private cb: (e: unknown[]) => void) {}
      observe() { this.cb([{ contentRect: { width: 900 } }]); }
      disconnect() {}
    });
  });
  afterEach(() => { w?.unmount(); w = null; document.body.innerHTML = ''; vi.unstubAllGlobals(); });

  it('lists each switch group, selects its keys on click, shows a swatch on every cap, and writes nothing', async () => {
    const device = useDeviceStore();
    await device.connectDemo();
    const mock = device.transport as MockTransport;
    const perf = usePerformanceStore();
    await perf.load();
    // The demo board has one switch: fit another in three keys (before the write spies start) so there are two groups.
    perf.applySwitch({ kind: 'catalog', entry: findSwitch(perf.catalog, 4208)! }, [0, 1, 2]);
    await useSyncStore().flush();
    await perf.load(true);
    const writes = [vi.spyOn(mock, 'setPerformance'), vi.spyOn(mock, 'commit')];
    ({ w } = await mountPerformance('switch'));
    await flushPromises();

    const expected = groupKeys(device.keys.map((k) => k.id), (id) => perf.keySwitch(id), (ks) => identityOrder(ks, perf.catalog));
    const rows = w.findAll('.swp__row');
    expect(rows).toHaveLength(expected.length);
    expect(expected.length).toBeGreaterThan(1);
    rows.forEach((r, i) => expect(r.find('.swp__count').text()).toBe(`${expected[i].ids.length} phím`));

    // every keycap has a swatch in .cap__extra
    expect(w.findAll('.cap')).toHaveLength(device.keys.length);
    expect(w.findAll('.cap__extra .swatch')).toHaveLength(device.keys.length);

    // nothing selected: the card says so and its button is disabled
    const change = () => w!.find('.swc__foot button');
    expect(w.find('.swc__note').text()).toContain('Chưa chọn phím');
    expect(change().attributes('disabled')).toBeDefined();
    // the change button sits in the footer of the selected-keys card (the right-hand card), not in its header
    expect(w.findAll('.swp > .card')[1].find('.swc__foot button').exists()).toBe(true);
    expect(w.findAll('.swp > .card')[1].find('.card__actions').exists()).toBe(false);

    await rows[1].trigger('click');
    expect(useSelectionStore().ids).toEqual([...expected[1].ids].sort((a, b) => a - b));
    expect(rows[1].attributes('aria-pressed')).toBe('true');
    expect(rows[0].attributes('aria-pressed')).toBe('false');
    expect(change().attributes('disabled')).toBeUndefined();

    for (const s of writes) expect(s).not.toHaveBeenCalled();
  });
});

describe('Switch and Calibration tabs (E: tabs of the Performance page)', () => {
  const at = async (to: RouteLocationRaw) => {
    const device = useDeviceStore();
    if (!device.connected) await device.connectDemo();
    const m = await mountAt(to);
    w = m.w;
    sidebar?.unmount();
    sidebar = mount(Sidebar, { props: { referenceNavigation: true }, global: { plugins: [getActivePinia()!, m.router] }, attachTo: document.body });
    return { router: m.router, device };
  };
  const destination = (id: string) => sidebar!.find(`[data-destination="${id}"]`);
  const selected = () => [w!.find('#ptab-panel').attributes('data-workspace')];

  beforeEach(() => {
    setActivePinia(createPinia());
    locale.value = 'vi';
    localStorage.clear();
    vi.stubGlobal('ResizeObserver', class {
      constructor(private cb: (e: unknown[]) => void) {}
      observe() { this.cb([{ contentRect: { width: 900 } }]); }
      disconnect() {}
    });
  });
  afterEach(() => {
    useCalibrationStore().phase = 'idle'; // unmounting a running session would cancel it
    sidebar?.unmount(); sidebar = null;
    w?.unmount(); w = null; document.body.innerHTML = ''; localStorage.clear(); vi.unstubAllGlobals();
  });

  it('opens the tab from ?tab=, then localStorage (ae64.perfTab), then Travel; old /switch links land on their tab', async () => {
    await at('/switch?tab=calibration');
    expect(selected()).toEqual(['calibration']);
    expect(w!.find('.kbrow').exists()).toBe(true);
    w!.unmount(); w = null;

    localStorage.setItem('ae64.perfTab', 'calibration');
    await at('/performance');
    expect(selected()).toEqual(['calibration']);
    w!.unmount(); w = null;

    localStorage.setItem('ae64.perfTab', 'bogus');
    localStorage.setItem('ae64.switchTab', 'calibration'); // the old key is no longer read
    await at('/performance?tab=nope');
    // G2: the Actuation workspace hides the tab row; the normalised Travel intent shows its heading
    expect(selected()).toEqual(['travel']);
    expect(w!.find('.ws-head__title').exists()).toBe(true);
    w!.unmount(); w = null;

    await at('/switch');
    expect(selected()).toEqual(['switch']);
    expect(w!.find('.swp').exists()).toBe(true);
  });

  it('a context destination saves the choice and adds one history entry (Back returns), and sends nothing', async () => {
    const { router, device } = await at('/performance?tab=advanced');
    const mock = device.transport as MockTransport;
    const writes = [vi.spyOn(mock, 'setPerformance'), vi.spyOn(mock, 'commit')];
    await destination('calibration').trigger('click');
    await flushPromises();
    expect(router.currentRoute.value.query.tab).toBe('calibration');
    expect(localStorage.getItem('ae64.perfTab')).toBe('calibration');
    expect(selected()).toEqual(['calibration']);
    router.back();
    await vi.waitFor(() => expect(router.currentRoute.value.query.tab).toBe('advanced'));
    for (const s of writes) expect(s).not.toHaveBeenCalled();
  });

  it('"Hiệu chuẩn ngay" in the uncalibrated status opens the Calibration tab and sends nothing', async () => {
    const { router, device } = await at('/performance?tab=switch');
    const mock = device.transport as MockTransport;
    const writes = [vi.spyOn(mock, 'setPerformance'), vi.spyOn(mock, 'commit')];
    const k = device.keys[0];
    const m = mock as unknown as { axis: Map<string, { calibrate: number }> };
    m.axis.get(`${k.row}:${k.col}`)!.calibrate = 0; // the board reports the key uncalibrated
    await usePerformanceStore().load(true);
    await flushPromises();
    expect(usePerformanceStore().uncalibrated).toEqual([k.id]);
    await w!.find('.swp__recal-go').trigger('click');
    await flushPromises();
    expect(router.currentRoute.value.query.tab).toBe('calibration');
    expect(selected()).toEqual(['calibration']);
    for (const s of writes) expect(s).not.toHaveBeenCalled();
  });

  it('/calibration redirects to the Calibration tab', async () => {
    const { router } = await at('/calibration');
    expect(router.currentRoute.value.path).toBe('/performance');
    expect(router.currentRoute.value.query.tab).toBe('calibration');
    expect(selected()).toEqual(['calibration']);
  });

  it('keeps keyboard focus and current destination while a busy calibration blocks navigation', async () => {
    const { router, device } = await at('/performance?tab=calibration');
    const writes = [vi.spyOn(device.transport!, 'setPerformance'), vi.spyOn(device.transport!, 'commit')];
    useCalibrationStore().phase = 'running';
    await flushPromises();
    const link = destination('advanced');
    (link.element as HTMLElement).focus();
    expect(document.activeElement).toBe(link.element);
    expect(destination('calibration').attributes('aria-current')).toBe('page');
    await link.trigger('click');
    await flushPromises();
    expect(router.currentRoute.value.query.tab).toBe('calibration');
    expect(selected()).toEqual(['calibration']);
    expect(destination('calibration').attributes('aria-current')).toBe('page');
    writes.forEach((spy) => expect(spy).not.toHaveBeenCalled());
  });

  it('context navigation uses ordinary focusable links and only activates the chosen destination', async () => {
    const { router } = await at('/performance?tab=calibration');
    const advanced = destination('advanced');
    expect(advanced.element.tagName).toBe('A');
    expect(advanced.attributes('href')).toContain('tab=advanced');
    expect(advanced.attributes('tabindex')).toBe('0');
    (advanced.element as HTMLElement).focus();
    expect(document.activeElement).toBe(advanced.element);
    expect(selected()).toEqual(['calibration']);
    expect(destination('calibration').attributes('aria-current')).toBe('page');
    await advanced.trigger('click');
    await flushPromises();
    expect(router.currentRoute.value.query.tab).toBe('advanced');
    expect(selected()).toEqual(['advanced']);
    expect(destination('advanced').attributes('aria-current')).toBe('page');
    expect(destination('calibration').attributes('aria-current')).toBeUndefined();
    expect(w!.find('[role="tablist"]').exists()).toBe(false);
  });

  it('explains the calibration lock and preserves every guarded workspace destination', async () => {
    const { router } = await at('/performance?tab=calibration');
    expect(w!.find('.ph__lock').exists()).toBe(false);
    for (const phase of ['starting', 'running', 'finishing'] as const) {
      useCalibrationStore().phase = phase;
      await flushPromises();
      expect(w!.find('.ph__lock').text()).toBe(t('ptab.locked'));
      for (const tab of ['travel', 'advanced', 'switch', 'test']) {
        await router.push(`/performance?tab=${tab}`);
        await flushPromises();
        expect(router.currentRoute.value.query.tab).toBe('calibration');
        expect(selected()).toEqual(['calibration']);
      }
      expect(destination('calibration').attributes('aria-current')).toBe('page');
    }
  });

  it('refuses a route update to another tab while calibration is busy', async () => {
    const { router } = await at('/performance?tab=calibration');
    useCalibrationStore().phase = 'running';
    await router.push('/performance?tab=switch');
    await flushPromises();
    expect(router.currentRoute.value.query.tab).toBe('calibration');
    expect(selected()).toEqual(['calibration']);
    await router.push('/performance'); // the nav item: normalised to the stored tab, the current one
    expect(selected()).toEqual(['calibration']);
    await router.push('/switch'); // an old link to another tab
    expect(router.currentRoute.value.query.tab).toBe('calibration');
    await router.push('/performance?tab=calibration');
    expect(router.currentRoute.value.query.tab).toBe('calibration');

    useCalibrationStore().phase = 'idle';
    await router.push('/performance?tab=switch');
    await flushPromises();
    expect(selected()).toEqual(['switch']);
  });

  it('calibration: Start sits in the progress card and still opens the confirm, then starts the session', async () => {
    await at('/performance?tab=calibration');
    const cal = useCalibrationStore();
    const start = vi.spyOn(cal, 'start').mockResolvedValue(undefined as never);
    await vi.waitFor(() => expect(cal.loaded).toBe(true)); // Start is off until the keys' status was read (DESIGN D §4)
    await flushPromises();
    const progress = w!.find('.progress');
    expect(w!.findAll('.grid > .card')[0].find('.actions').exists()).toBe(false);
    const btn = progress.find('.ses__top .actions button');
    expect(btn.exists()).toBe(true);
    expect(btn.text()).toContain('Bắt đầu');
    await btn.trigger('click');
    await flushPromises();
    expect(start).not.toHaveBeenCalled(); // the confirm dialog comes first
    const ok = [...document.body.querySelectorAll('button')].filter((b) => b.textContent?.trim().startsWith('Bắt đầu')).pop()!;
    ok.click();
    await flushPromises();
    expect(start).toHaveBeenCalledTimes(1);
  });

  it('calibration: Start is disabled on a board that is not allowed', async () => {
    await at('/performance?tab=calibration');
    useDeviceStore().boardAllowed = false;
    await flushPromises();
    const btn = w!.find('.progress .ses__top .actions button');
    expect(btn.text()).toContain('Bắt đầu');
    expect(btn.attributes('disabled')).toBeDefined();
  });
});
