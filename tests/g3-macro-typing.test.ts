import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createMemoryHistory, createRouter } from 'vue-router';
import MacroPage from '../src/pages/MacroPage.vue';
import TypingPage from '../src/pages/TypingPage.vue';
import { useDeviceStore } from '../src/stores/device';
import { useMacroStore } from '../src/stores/macro';
import { MockTransport } from '../src/protocol';
import { locale } from '../src/i18n/locale';
import { t } from '../src/i18n/vi';
import { PREFS_KEY, RESULTS_KEY } from '../src/typing/store';

class ResizeObserverStub { observe() {} unobserve() {} disconnect() {} }
let wrapper: VueWrapper | undefined;
const button = (label: string) => [...document.body.querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent?.trim() === label)!;
async function settle(check: () => boolean) {
  for (let n = 0; n < 1000 && !check(); n++) await new Promise(resolve => setTimeout(resolve, 5));
  expect(check()).toBe(true);
  await flushPromises();
}
beforeEach(() => {
  localStorage.clear();
  locale.value = 'en';
  vi.stubGlobal('ResizeObserver', ResizeObserverStub);
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  wrapper?.unmount(); wrapper = undefined;
  vi.restoreAllMocks(); vi.unstubAllGlobals();
  document.body.innerHTML = ''; localStorage.clear();
});
async function macroPage() {
  const pinia = createPinia(); setActivePinia(pinia);
  const device = useDeviceStore(); await device.connectDemo();
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/macro', component: MacroPage }] });
  await router.push('/macro');
  wrapper = mount({ template: '<RouterView />' }, { global: { plugins: [pinia, router] }, attachTo: document.body });
  const macro = useMacroStore();
  await settle(() => macro.loaded && !macro.loading);
  const mock = device.transport as MockTransport;
  return { macro, meta: vi.spyOn(mock, 'setMacroMeta'), actions: vi.spyOn(mock, 'writeMacroActions') };
}

describe('G3 macro and typing workflow composition', () => {
  it('keeps catalog keyboard selection and per-slot drafts local until explicitly saved', async () => {
    const { meta, actions } = await macroPage();
    expect(wrapper!.findAll('.macro-library [role="tab"]')).toHaveLength(16);
    await wrapper!.find('#macro-tab-0').trigger('keydown', { key: 'End' });
    expect(wrapper!.find('#macro-tab-15').attributes('aria-selected')).toBe('true');
    button(t('macro.add')).click(); await flushPromises();
    expect(wrapper!.find('#macro-panel .badge').text()).toBe(t('macro.dirty'));
    await wrapper!.find('#macro-tab-14').trigger('click');
    await wrapper!.find('#macro-tab-15').trigger('click');
    expect(wrapper!.findAll('.seqcard .row')).toHaveLength(1);
    button(t('macro.discard')).click(); await flushPromises();
    expect(wrapper!.findAll('.seqcard .row')).toHaveLength(0);
    expect(meta).not.toHaveBeenCalled(); expect(actions).not.toHaveBeenCalled();
  });

  it('records balanced output into the sequence and commits only the explicit Save action', async () => {
    const { macro, meta, actions } = await macroPage();
    await wrapper!.find('#macro-tab-15').trigger('click');
    button(t('macro.record')).click(); await flushPromises();
    expect(wrapper!.find('.recbar').exists()).toBe(true);
    expect(wrapper!.find('#macro-tab-14').attributes('disabled')).toBeDefined();
    for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { code: 'KeyA', key: 'a', bubbles: true, cancelable: true }));
    button(t('macro.stop')).click(); await flushPromises();
    expect(wrapper!.findAll('.seqcard .row')).toHaveLength(2);
    expect(meta).not.toHaveBeenCalled(); expect(actions).not.toHaveBeenCalled();
    const saved = vi.spyOn(macro, 'save');
    button(t('macro.save')).click();
    await settle(() => saved.mock.results.length > 0);
    await saved.mock.results[0].value;
    await flushPromises();
    expect(wrapper!.find('.badge').exists()).toBe(false);
    expect(actions).toHaveBeenCalled();
    expect(macro.slots[15].actions.map(a => [a.keycode, a.down])).toEqual([[4, true], [4, false]]);
  });

  it('runs a word test, reveals results, retries, and confirms local history clearing without device traffic', async () => {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ lang: 'en', content: 'words', kind: 'words', time: 30, count: 10, readNext: false }));
    const pinia = createPinia(); setActivePinia(pinia);
    const device = useDeviceStore();
    const transport = new MockTransport({ latencyMs: 0 }); device.transport = transport;
    const exchange = vi.spyOn(transport, 'exchange');
    let now = 1000; vi.spyOn(performance, 'now').mockImplementation(() => now);
    wrapper = mount(TypingPage, { global: { plugins: [pinia] }, attachTo: document.body });
    const words = wrapper.findAll('.tt-w').map(word => word.text());
    const box = wrapper.find('#tt-box');
    await box.setValue(words[0] + ' ');
    expect(wrapper.find('.tt').attributes('data-phase')).toBe('running');
    now += 20000;
    await box.setValue(words.join(' ') + ' '); await flushPromises();
    expect(wrapper.find('.tt').attributes('data-phase')).toBe('done');
    expect(document.activeElement?.id).toBe('tt-res-title');
    expect(wrapper.findAll('.tt-history__scroll tbody tr')).toHaveLength(1);
    expect(JSON.parse(localStorage.getItem(RESULTS_KEY)!)).toHaveLength(1);
    button(t('tt.again')).click(); await flushPromises();
    expect(wrapper.find('.tt').attributes('data-phase')).toBe('idle');
    expect(wrapper.findAll('.tt-w').map(word => word.text())).toEqual(words);
    button(t('tt.clear')).click(); await flushPromises();
    button(t('tt.cancel')).click(); await flushPromises();
    expect(wrapper.findAll('.tt-hist tbody tr')).toHaveLength(1);
    button(t('tt.clear')).click(); await flushPromises();
    button(t('tt.clearOk')).click(); await flushPromises();
    expect(wrapper.find('.tt-hist').exists()).toBe(false);
    expect(localStorage.getItem(RESULTS_KEY)).toBeNull();
    expect(exchange).not.toHaveBeenCalled();
  });
});
