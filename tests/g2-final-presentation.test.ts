import { afterEach, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { flushPromises, type VueWrapper } from '@vue/test-utils';
import { mountAt } from './mountPerformance';
import { useDeviceStore } from '../src/stores/device';
import { usePerformanceStore } from '../src/stores/performance';
import { useSettingsStore } from '../src/stores/settings';
import { useSyncStore } from '../src/stores/sync';
import { t } from '../src/i18n/vi';

let wrapper: VueWrapper | undefined;
afterEach(async () => {
  await useSyncStore().flush();
  wrapper?.unmount();
  document.body.innerHTML = '';
  await useDeviceStore().disconnect();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('Quick has one load-error heading and one keyboard reachable retry that restores editors', async () => {
  const pinia = createPinia();
  setActivePinia(pinia);
  vi.stubGlobal('ResizeObserver', class {
    observe() {} unobserve() {} disconnect() {}
  });
  const device = useDeviceStore();
  await device.connectDemo();
  const perf = usePerformanceStore();
  await perf.load();
  await useSettingsStore().load();
  const { w } = await mountAt('/overview', { plugins: [pinia] });
  wrapper = w;
  await flushPromises();
  perf.loadError = 'Mock read interrupted';
  await flushPromises();
  expect(w.findAll('h2, h3').filter((h) => h.text() === t('perf.loadFailed'))).toHaveLength(1);
  expect(w.text().split('Mock read interrupted')).toHaveLength(2);
  const retries = w.findAll('button').filter((button) => button.text() === t('perf.reload'));
  expect(retries).toHaveLength(1);
  const retry = retries[0];
  expect(retry.attributes('disabled')).toBeUndefined();
  expect(retry.attributes('tabindex')).not.toBe('-1');
  (retry.element as HTMLButtonElement).focus();
  expect(document.activeElement).toBe(retry.element);
  expect(w.find('.qk__panels').exists()).toBe(false);
  const load = vi.spyOn(perf, 'load');
  await retry.trigger('click');
  // Await the actual sequential device read instead of racing a one-second UI poll.
  await load.mock.results[0]!.value;
  expect(perf.loading).toBe(false);
  await flushPromises();
  expect(load).toHaveBeenCalledExactlyOnceWith(true);
  expect(perf.loadError).toBeNull();
  expect(w.find('.qk__panels').exists()).toBe(true);
}, 15_000);
