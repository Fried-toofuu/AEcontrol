import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia, type Pinia } from 'pinia';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createMemoryHistory, createRouter } from 'vue-router';
import SettingsPage from '../src/pages/SettingsPage.vue';
import TopBar from '../src/components/shell/TopBar.vue';
import { routes, installPerfTabGuard } from '../src/router';
import { useDeviceStore } from '../src/stores/device';
import { useSettingsStore } from '../src/stores/settings';
import { useSyncStore } from '../src/stores/sync';
import { setLocale } from '../src/i18n/locale';
import { setTheme } from '../src/theme';
import { t } from '../src/i18n/vi';
import { workspaceText } from '../src/i18n/workspaces';

let pinia: Pinia;
let wrapper: VueWrapper | undefined;
beforeEach(() => {
  pinia = createPinia(); setActivePinia(pinia); localStorage.clear(); setLocale('en');
});
afterEach(async () => {
  wrapper?.unmount(); wrapper = undefined;
  await useSyncStore().flush();
  await useDeviceStore().disconnect({ flush: false });
  document.body.innerHTML = ''; setLocale('vi'); setTheme('graphite'); vi.restoreAllMocks();
});

async function settings() {
  const device = useDeviceStore(); await device.connectDemo('pro');
  await useSettingsStore().load();
  const router = createRouter({ history: createMemoryHistory(), routes });
  installPerfTabGuard(router); await router.push('/settings');
  wrapper = mount(SettingsPage, { global: { plugins: [pinia, router] }, attachTo: document.body });
  await flushPromises();
  return { device, wrapper };
}

it('names device-scoped standalone headers from the current destination in both locales', async () => {
  await useDeviceStore().connectDemo('pro');
  const router = createRouter({ history: createMemoryHistory(), routes });
  installPerfTabGuard(router);
  await router.push('/performance?tab=switch');
  wrapper = mount(TopBar, { global: { plugins: [pinia, router] } });
  for (const language of ['en', 'vi'] as const) {
    setLocale(language);
    for (const [tab, label] of [['switch', 'swp.tabSwitch'], ['calibration', 'swp.tabCalibration']] as const) {
      await router.push({ path: '/performance', query: { tab } });
      await flushPromises();
      expect(wrapper.get('.top__title').text()).toBe(t(label));
      expect(wrapper.find('.ps').exists()).toBe(false);
    }
  }
});

it('separates local appearance/data from guarded device settings without writing on view changes', async () => {
  const { device, wrapper } = await settings();
  const transport = device.transport!;
  const writes = [vi.spyOn(transport, 'setSystemMode'), vi.spyOn(transport, 'setPollingRate'),
    vi.spyOn(transport, 'setRgbSleep'), vi.spyOn(transport, 'setPerformance'), vi.spyOn(transport, 'commit')];
  expect(wrapper.get('#settings-application').text()).toBe(workspaceText('application'));
  expect(wrapper.get('#settings-device').text()).toBe(workspaceText('device'));
  expect(wrapper.get('#settings-local-data').text()).toBe(workspaceText('localData'));
  expect(wrapper.get('.settings-local').findAll('#dl-title')).toHaveLength(1);
  expect(wrapper.get('.settings-local').find('[data-setting="pollingRate"]').exists()).toBe(false);
  await wrapper.get('.settings-heading').trigger('pointerenter');
  setLocale('vi'); setTheme('light'); await flushPromises();
  expect(wrapper.get('#settings-application').text()).toBe(workspaceText('application'));
  expect(wrapper.get('[data-setting="pollingRate"]').text()).toContain(t('settings.pollingRate'));
  for (const write of writes) expect(write).not.toHaveBeenCalled();
});

it('keeps appearance and local data available when device values cannot be read', async () => {
  const { wrapper } = await settings();
  useSettingsStore().loadError = 'Mock unavailable';
  await flushPromises();
  expect(wrapper.findAll('.settings-appearance')).toHaveLength(1);
  expect(wrapper.findAll('#dl-title')).toHaveLength(1);
  expect(wrapper.findAll('[data-setting="pollingRate"]')).toHaveLength(0);
  expect(wrapper.text()).toContain('Mock unavailable');
  const reload = wrapper.findAll('button').filter(button => button.text() === t('settings.reload'));
  expect(reload).toHaveLength(1);
  expect(reload[0].attributes('disabled')).toBeUndefined();
});
