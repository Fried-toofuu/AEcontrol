import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia, type Pinia } from 'pinia';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createMemoryHistory, createRouter } from 'vue-router';
import { ref } from 'vue';
import { installPerfTabGuard, routes } from '../src/router';
import { useDeviceStore } from '../src/stores/device';
import { useFirmwareStore } from '../src/stores/firmware';
import { setLocale } from '../src/i18n/locale';
import { setTheme } from '../src/theme';
import Sidebar from '../src/components/shell/Sidebar.vue';
import TopBar from '../src/components/shell/TopBar.vue';
import ProfileSelect from '../src/components/shell/ProfileSelect.vue';
import DeviceCard from '../src/components/shell/DeviceCard.vue';
import { t } from '../src/i18n/vi';
import { TRAVEL_VIEW, type TravelMetric } from '../src/components/performance/travel-view';

let pinia: Pinia;
const mounted: VueWrapper[] = [];

beforeEach(() => {
  pinia = createPinia();
  setActivePinia(pinia);
  localStorage.clear();
  setLocale('en');
});

afterEach(async () => {
  while (mounted.length) mounted.pop()!.unmount();
  await useDeviceStore().disconnect({ flush: false });
  await flushPromises();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

async function shell(path = '/overview') {
  const router = createRouter({ history: createMemoryHistory(), routes });
  installPerfTabGuard(router);
  await router.push(path);
  await router.isReady();
  const metric = ref<TravelMetric>('actuation');
  const global = { plugins: [pinia, router], provide: { [TRAVEL_VIEW as symbol]: metric } };
  const sidebar = mount(Sidebar, { props: { referenceNavigation: true }, global, attachTo: document.body });
  const header = mount(TopBar, { global, attachTo: document.body });
  mounted.push(sidebar, header);
  await flushPromises();
  return { router, metric, sidebar, header };
}

describe('foundation navigation and presentation boundaries', () => {
  it('keeps interrupted calibration recovery visible in the device disclosure without retrying automatically', async () => {
    const device = useDeviceStore();
    await device.connectDemo('pro');
    const retry = vi.spyOn(device, 'retryLeftCalibration');
    const card = mount(DeviceCard, { props: { disclosure: true }, global: { plugins: [pinia] } });
    mounted.push(card);
    expect(card.get('details').attributes('open')).toBeUndefined();
    device.staleCalibration = true;
    await flushPromises();
    expect(card.get('details').attributes('open')).toBeDefined();
    expect(card.get('summary').text()).toContain(t('calibration.leftStopFailedShort'));
    expect(card.get('[data-test="stale-calibration"]').text()).toContain(t('calibration.leftRetry'));
    expect(retry).not.toHaveBeenCalled();
    device.staleCalibration = false;
  });

  it('changes the existing travel view without losing deep-link queries or writing to the mock', async () => {
    const device = useDeviceStore();
    await device.connectDemo('pro');
    const transport = device.transport!;
    const writes = [vi.spyOn(transport, 'setPerformance'), vi.spyOn(transport, 'commit'),
      vi.spyOn(transport, 'setKeycode'), vi.spyOn(transport, 'setSystemMode'), vi.spyOn(transport, 'setPollingRate'),
      vi.spyOn(transport, 'setProfileName'), vi.spyOn(transport, 'setLightingBase'), vi.spyOn(transport, 'writeLedMatrix'),
      vi.spyOn(transport, 'startCalibration'), vi.spyOn(transport, 'setDks'), vi.spyOn(transport, 'gamepadWrite')];
    const s = await shell('/performance?tab=travel&key=3&source=bookmark');
    const rapid = s.sidebar.get('[data-destination="rapid"]');
    await rapid.trigger('focus');
    await rapid.trigger('pointerenter');
    await rapid.trigger('click');
    await flushPromises();
    expect(s.router.currentRoute.value.query).toEqual({ tab: 'travel', key: '3', source: 'bookmark' });
    expect(s.metric.value).toBe('rt');
    expect(rapid.attributes('aria-current')).toBe('page');
    await s.sidebar.get('[data-destination="actuation"]').trigger('click');
    await flushPromises();
    expect(s.metric.value).toBe('actuation');
    setTheme('light');
    setLocale('vi');
    await flushPromises();
    await new Promise((resolve) => setTimeout(resolve, 400));
    for (const write of writes) expect(write).not.toHaveBeenCalled();
  });

  it('keeps the current travel view when a leave guard refuses the destination', async () => {
    await useDeviceStore().connectDemo('pro');
    const s = await shell();
    s.router.beforeEach(() => false);
    await s.sidebar.get('[data-destination="rapid"]').trigger('click');
    await flushPromises();
    expect(s.router.currentRoute.value.path).toBe('/overview');
    expect(s.metric.value).toBe('actuation');
  });

  it('keeps generic read-only and Firmware Labs destinations guarded in the new navigation', async () => {
    await useDeviceStore().connectGenericMock('g60', { latencyMs: 0 });
    const s = await shell();
    expect(s.sidebar.find('[data-destination="gamepad"]').exists()).toBe(false);
    expect(s.sidebar.find('[data-destination="calibration"]').exists()).toBe(false);
    await s.router.push('/settings');
    await flushPromises();
    expect(s.sidebar.find('[data-destination="firmware"]').exists()).toBe(false);
    useFirmwareStore().enabled = true;
    await flushPromises();
    expect(s.sidebar.find('[data-destination="firmware"]').exists()).toBe(true);
    await s.router.push('/gamepad');
    expect(s.router.currentRoute.value.path).toBe('/overview');
  });

  it('owns the profile selector once in the header and omits it for device settings and switches', async () => {
    await useDeviceStore().connectDemo('pro');
    const s = await shell('/performance?tab=travel');
    expect(s.sidebar.findAllComponents(ProfileSelect)).toHaveLength(0);
    expect(s.header.findAllComponents(ProfileSelect)).toHaveLength(1);
    await s.router.push('/settings');
    await flushPromises();
    expect(s.header.findAllComponents(ProfileSelect)).toHaveLength(0);
    await s.router.push('/performance?tab=switch');
    await flushPromises();
    expect(s.header.findAllComponents(ProfileSelect)).toHaveLength(0);
    await s.router.push('/keymap');
    await flushPromises();
    expect(s.header.findAllComponents(ProfileSelect)).toHaveLength(1);
  });
});

