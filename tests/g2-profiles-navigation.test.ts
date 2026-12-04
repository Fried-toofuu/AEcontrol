import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia, type Pinia } from 'pinia';
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils';
import { createMemoryHistory, createRouter } from 'vue-router';
import { ref } from 'vue';
import { routes, installPerfTabGuard } from '../src/router';
import { useDeviceStore } from '../src/stores/device';
import { TRAVEL_VIEW } from '../src/components/performance/travel-view';
import Sidebar from '../src/components/shell/Sidebar.vue';
import ProfileSelect from '../src/components/shell/ProfileSelect.vue';
import ProfileCard from '../src/components/profiles/ProfileCard.vue';
import { setLocale } from '../src/i18n/locale';
import { t } from '../src/i18n/vi';

let pinia: Pinia;
const wrappers: VueWrapper[] = [];
beforeEach(() => {
  pinia = createPinia(); setActivePinia(pinia); localStorage.clear(); setLocale('en');
});
afterEach(async () => {
  wrappers.splice(0).forEach(wrapper => wrapper.unmount());
  await useDeviceStore().disconnect({ flush: false });
  document.body.innerHTML = ''; vi.restoreAllMocks();
});

it('keeps the actual route active while hovering and focusing another destination', async () => {
  await useDeviceStore().connectDemo('pro');
  const router = createRouter({ history: createMemoryHistory(), routes });
  installPerfTabGuard(router); await router.push('/profiles');
  const wrapper = mount(Sidebar, { props: { referenceNavigation: true },
    global: { plugins: [pinia, router], provide: { [TRAVEL_VIEW as symbol]: ref('rt') } }, attachTo: document.body });
  wrappers.push(wrapper);
  await wrapper.get('[data-destination="rapid"]').trigger('pointerenter');
  await wrapper.get('[data-destination="rapid"]').trigger('focus');
  expect(wrapper.findAll('.side__destination[aria-current="page"]').map(item => item.attributes('data-destination'))).toEqual(['profiles']);
  expect(wrapper.get('[data-destination="rapid"]').classes()).not.toContain('side__destination--on');
  expect(router.currentRoute.value.fullPath).toBe('/profiles');
});

it('retains full CJK profile names in header accessible names and dropdown options', async () => {
  const device = useDeviceStore(); await device.connectDemo('pro');
  device.profileNames[0] = '配置一長名稱測試';
  const rename = vi.spyOn(device, 'renameProfile');
  const router = createRouter({ history: createMemoryHistory(), routes }); await router.push('/profiles');
  const wrapper = mount(ProfileSelect, { props: { header: true }, global: { plugins: [pinia, router] }, attachTo: document.body });
  wrappers.push(wrapper);
  expect(wrapper.get('.ps__trigger').attributes('aria-label')).toContain(device.profileNames[0]);
  await wrapper.get('.ps__trigger').trigger('click'); await flushPromises();
  expect(document.querySelector('[role="option"]')?.textContent).toContain(device.profileNames[0]);
  expect(rename).not.toHaveBeenCalled();
});

it('retains the complete long name during inline rename and restores it on cancel', async () => {
  await useDeviceStore().connectDemo('pro');
  const name = '配置一長名稱測試';
  const wrapper = mount(ProfileCard, { props: { index: 0, name, active: true, values: null,
    at: null, read: null, loadedCount: 0, busy: false, switching: false, calibrating: false, canRename: true, editing: false },
    global: { plugins: [pinia] }, attachTo: document.body });
  wrappers.push(wrapper);
  expect(wrapper.get('h3').text()).toContain(name);
  await wrapper.setProps({ editing: true }); await flushPromises();
  expect(wrapper.get('input').element.value).toBe(name);
  await wrapper.get('input').setValue('temporary');
  await wrapper.get('input').trigger('keydown', { key: 'Escape' });
  expect(wrapper.emitted('close')).toHaveLength(1);
  await wrapper.setProps({ editing: false });
  expect(wrapper.get('h3').text()).toContain(name);
});

it('names the header profile selector in both locales without claiming sidebar ownership', () => {
  for (const locale of ['en', 'vi'] as const) {
    setLocale(locale);
    expect(t('pf.cardsSub')).not.toMatch(/sidebar/i);
    expect(t('pf.cardsSub')).toContain(locale === 'en' ? 'header' : 'đầu trang');
  }
});
