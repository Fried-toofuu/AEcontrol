import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia, type Pinia } from 'pinia';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { defineComponent, h, ref } from 'vue';
import { RouterView } from 'vue-router';
import { perfRouter } from './mountPerformance';
import Sidebar from '../src/components/shell/Sidebar.vue';
import { TRAVEL_VIEW, type TravelMetric } from '../src/components/performance/travel-view';
import { useDeviceStore } from '../src/stores/device';
import { useAdvancedStore } from '../src/stores/advanced';
import { useHistoryStore } from '../src/stores/history';
import { useSelectionStore } from '../src/stores/selection';
import { useSyncStore } from '../src/stores/sync';
import { clearTuningSnapshots } from '../src/stores/tuning';
import { PHYSICAL_KEYS } from '../src/protocol';
import { setLocale } from '../src/i18n/locale';
import { t } from '../src/i18n/vi';

let wrapper: VueWrapper | undefined;
let pinia: Pinia;
beforeEach(() => {
  pinia = createPinia();
  setActivePinia(pinia);
  localStorage.clear();
  clearTuningSnapshots();
  setLocale('en');
  vi.stubGlobal('ResizeObserver', class {
    constructor(private callback: (entries: unknown[]) => void) {}
    observe() { this.callback([{ contentRect: { width: 900 } }]); }
    unobserve() {}
    disconnect() {}
  });
});
afterEach(async () => {
  await useSyncStore().flush();
  wrapper?.unmount();
  wrapper = undefined;
  await useDeviceStore().disconnect({ flush: false });
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

for (const [initial, destination, expected] of [
  ['actuation', 'rapid', 'rt'], ['rt', 'actuation', 'actuation'],
] as const) {
  for (const retryThroughSidebar of [true, false]) {
  it(`retains ${destination} intent through cancellation and ${retryThroughSidebar ? 'sidebar retry' : 'an unrelated deep link'}`, async () => {
    const device = useDeviceStore();
    await device.connectDemo('pro');
    await device.switchProfile(1);
    await useAdvancedStore().load();
    await import('../src/components/advanced/AdvancedTab.vue');
    const router = perfRouter();
    await router.push('/performance?tab=advanced&source=bookmark#scope');
    const metric = ref<TravelMetric>(initial);
    wrapper = mount(defineComponent({
      setup: () => () => h('div', [h(Sidebar, { referenceNavigation: true }), h(RouterView)]),
    }), {
      global: { plugins: [pinia, router], provide: { [TRAVEL_VIEW as symbol]: metric } },
      attachTo: document.body,
    });
    await vi.waitFor(() => expect(wrapper!.find('.item__main').exists()).toBe(true));
    await wrapper.get('.item__main').trigger('click');
    await flushPromises();
    useSelectionStore().selectMany([PHYSICAL_KEYS.find((key) => key.name === 'W')!.id]);
    await flushPromises();
    expect(useHistoryStore().suspended).toBe(true);
    const writes = [vi.spyOn(device.transport!, 'setPerformance'), vi.spyOn(device.transport!, 'setDks'),
      vi.spyOn(device.transport!, 'commit')];
    const clickDestination = async () => {
      await wrapper!.get(`[data-destination="${destination}"]`).trigger('click');
      await flushPromises();
    };
    const answer = async (label: string) => {
      const button = [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')]
        .find((element) => element.textContent?.trim() === label)!;
      expect(button).toBeDefined();
      button.click();
      await flushPromises();
    };
    await clickDestination();
    expect(router.currentRoute.value.query.tab).toBe('advanced');
    expect(metric.value).toBe(initial);
    await answer(t('advanced.discardKeep'));
    expect(metric.value).toBe(initial);
    expect(router.currentRoute.value.query.tab).toBe('advanced');
    if (retryThroughSidebar) await clickDestination();
    else await router.push('/performance?tab=travel&source=bookmark#scope');
    await answer(t('advanced.discardDo'));
    await vi.waitFor(() => expect(router.currentRoute.value.query.tab).toBe('travel'));
    expect(router.currentRoute.value.query.source).toBe('bookmark');
    expect(router.currentRoute.value.hash).toBe('#scope');
    const finalMetric = retryThroughSidebar ? expected : initial;
    expect(metric.value).toBe(finalMetric);
    expect(wrapper.get(`[data-destination="${finalMetric === 'rt' ? 'rapid' : 'actuation'}"]`).attributes('aria-current')).toBe('page');
    for (const write of writes) expect(write).not.toHaveBeenCalled();
  }, 20_000);
  }
}
