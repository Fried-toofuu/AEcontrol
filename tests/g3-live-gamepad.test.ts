import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createMemoryHistory, createRouter } from 'vue-router';
import GamepadPage from '../src/pages/GamepadPage.vue';
import { controlIndex } from '../src/protocol/gamepad';
import { useDeviceStore } from '../src/stores/device';
import { useGamepadStore } from '../src/stores/gamepad';
import { useSelectionStore } from '../src/stores/selection';
import { useSyncStore } from '../src/stores/sync';
import { useLiveStore } from '../src/stores/live';
import { locale } from '../src/i18n/locale';
import { t } from '../src/i18n/vi';

let wrapper: VueWrapper | null = null;
beforeEach(() => {
  setActivePinia(createPinia());
  locale.value = 'en';
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  vi.stubGlobal('ResizeObserver', class {
    constructor(private cb: (e: unknown[]) => void) {}
    observe() { this.cb([{ contentRect: { width: 420 } }]); }
    unobserve() {}
    disconnect() {}
  });
});
afterEach(async () => {
  wrapper?.unmount();
  wrapper = null;
  useLiveStore().stop();
  await useSyncStore().flush().catch(() => undefined);
  await flushPromises();
  document.body.innerHTML = '';
  locale.value = 'vi';
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
async function open() {
  const device = useDeviceStore();
  await device.connectDemo('pro-xinput');
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<i />' } }] });
  wrapper = mount(GamepadPage, { global: { plugins: [router] }, attachTo: document.body });
  const gp = useGamepadStore();
  await vi.waitFor(() => expect(gp.travelKnown && wrapper!.find('.gpo').exists()).toBe(true), { timeout: 10000 });
  return { device, gp, sync: useSyncStore(), sel: useSelectionStore() };
}
describe('Gamepad workspace editing and observation', () => {
  it('renders every output and opens the actual selected analog editor without queuing a write', async () => {
    const { device, gp, sync, sel } = await open();
    const before = JSON.stringify(gp.config);
    expect(wrapper!.findAll('[data-gp-tile]')).toHaveLength(24);
    const q = device.keys.find((k) => k.name === 'Q')!;
    sel.select(q.id);
    await flushPromises();
    expect(wrapper!.findAll('.gpc [role="slider"]')).toHaveLength(2);
    expect(wrapper!.find('.gpc').text()).toContain('Q');
    await wrapper!.find('[data-gp-tile="0"]').trigger('focus');
    await wrapper!.find('[data-gp-tile="0"]').trigger('mouseenter');
    locale.value = 'vi';
    await flushPromises();
    expect(JSON.stringify(gp.config)).toBe(before);
    expect(sync.pendingCount()).toBe(0);
  });
  it('the redesigned analog curve retains keyboard editing and the existing mock write path', async () => {
    const { device, gp, sync, sel } = await open();
    sel.select(device.keys.find((k) => k.name === 'Q')!.id);
    await flushPromises();
    const lt = controlIndex('LT');
    const before = gp.config!.bindings[lt].startUm;
    await wrapper!.find('.gpc [role="slider"]').trigger('keydown', { key: 'ArrowRight' });
    expect(gp.config!.bindings[lt].startUm).toBe(before + 10);
    expect(sync.pendingCount()).toBeGreaterThan(0);
    await sync.flush();
    expect(sync.pendingCount()).toBe(0);
  });
  it('travel observation starts only through its switch and stops on unmount while restoring all-key scope', async () => {
    await open();
    const live = useLiveStore();
    live.allKeys = false;
    expect(live.running).toBe(false);
    const start = vi.spyOn(live, 'start');
    const sw = wrapper!.findAll('button[role="switch"]').find((b) => b.attributes('aria-label') === t('gp.appRead'))!;
    await sw.trigger('click');
    await flushPromises();
    expect(start).toHaveBeenCalledTimes(1);
    expect(live.running).toBe(true);
    expect(live.allKeys).toBe(true);
    wrapper!.unmount();
    wrapper = null;
    expect(live.running).toBe(false);
    expect(live.allKeys).toBe(false);
    expect(cancelAnimationFrame).toHaveBeenCalled();
  });
});
