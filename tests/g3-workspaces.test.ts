import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createMemoryHistory, createRouter } from 'vue-router';
import DiagnosticsPage from '../src/pages/DiagnosticsPage.vue';
import FirmwarePage from '../src/pages/FirmwarePage.vue';
import { routes } from '../src/router';
import { useDeviceStore } from '../src/stores/device';
import { useFirmwareStore } from '../src/stores/firmware';
import { useSyncStore } from '../src/stores/sync';
import { setLocale } from '../src/i18n/locale';
import { t } from '../src/i18n/vi';

let wrapper: VueWrapper | undefined;
beforeEach(() => { setActivePinia(createPinia()); localStorage.clear(); setLocale('en'); });
afterEach(async () => {
  wrapper?.unmount(); wrapper = undefined;
  await useSyncStore().flush();
  await useDeviceStore().disconnect({ flush: false });
  vi.restoreAllMocks(); document.body.innerHTML = ''; setLocale('vi');
});

it('keeps the diagnostic packet tools functional and disposes their sole watcher', async () => {
  const device = useDeviceStore(); await device.connectDemo('pro');
  const originalWatch = device.watchPackets.bind(device);
  const disposed = vi.fn();
  const watcher = vi.spyOn(device, 'watchPackets').mockImplementation(() => {
    const stop = originalWatch();
    return () => { stop(); disposed(); };
  });
  const transport = device.transport!;
  const writes = [vi.spyOn(transport, 'commit'), vi.spyOn(transport, 'setPerformance'), vi.spyOn(transport, 'setKeycode')];
  const router = createRouter({ history: createMemoryHistory(), routes });
  await router.push('/diagnostics');
  wrapper = mount(DiagnosticsPage, { global: { plugins: [router] }, attachTo: document.body });
  await flushPromises();
  expect(wrapper.get('.diag-heading').text()).toBe(t('page.diagnostics'));
  expect(wrapper.findAll('.diag-stat-card')).toHaveLength(4);
  expect(wrapper.findAll('.diag-log-line').length).toBeGreaterThan(0);
  const search = wrapper.get('input[type="search"]');
  expect(search.attributes('aria-label')).toBe(t('diagnostics.searchPlaceholder'));
  await search.setValue('definitely-no-packet-match');
  expect(wrapper.get('.diag-log-empty').text()).toBe(t('diagnostics.logEmpty'));
  await search.setValue('');
  const pause = wrapper.findAll('button').find(b => b.text() === t('diagnostics.logPause'))!;
  await pause.trigger('click');
  expect(pause.text()).toBe(t('diagnostics.logResume'));
  await search.trigger('focus'); await search.trigger('pointerenter'); setLocale('vi');
  await flushPromises();
  for (const write of writes) expect(write).not.toHaveBeenCalled();
  expect(watcher).toHaveBeenCalledTimes(1);
  wrapper.unmount(); wrapper = undefined;
  expect(disposed).toHaveBeenCalledTimes(1);
});

it('retains the generic firmware exclusion without opening a session or exposing update steps', async () => {
  await useDeviceStore().connectGenericMock('g60', { latencyMs: 0 });
  const firmware = useFirmwareStore();
  const open = vi.spyOn(firmware, 'openPage');
  const router = createRouter({ history: createMemoryHistory(), routes });
  await router.push('/firmware');
  wrapper = mount(FirmwarePage, { global: { plugins: [router] } });
  await flushPromises();
  expect(wrapper.get('[data-testid="firmware-generic-only"]').text()).toBe(t('mkb.page.firmwareOnlyAe64'));
  expect(wrapper.find('.fw-steps').exists()).toBe(false);
  expect(open).not.toHaveBeenCalled();
  expect(firmware.active).toBe(false);
});
