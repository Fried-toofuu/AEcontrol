import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createMemoryHistory, createRouter } from 'vue-router';
import KeymapPage from '../src/pages/KeymapPage.vue';
import { useDeviceStore } from '../src/stores/device';
import { useSelectionStore } from '../src/stores/selection';
import { useKeymapStore } from '../src/stores/keymap';
import { useSyncStore } from '../src/stores/sync';
import { MockTransport } from '../src/protocol';
import { isWriteCommand } from '../src/protocol/safety';
import { locale } from '../src/i18n/locale';
import { t } from '../src/i18n/vi';

let wrapper: VueWrapper | null = null;
beforeEach(() => {
  setActivePinia(createPinia());
  locale.value = 'en';
  vi.stubGlobal('ResizeObserver', class {
    constructor(private callback: (entries: unknown[]) => void) {}
    observe() { this.callback([{ contentRect: { width: 800 } }]); }
    disconnect() {}
    unobserve() {}
  });
});
afterEach(async () => {
  await useSyncStore().flush();
  wrapper?.unmount();
  wrapper = null;
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  locale.value = 'vi';
});

async function open() {
  const device = useDeviceStore();
  await device.connectDemo('max');
  const keymap = useKeymapStore();
  await keymap.load();
  const writes: number[][] = [];
  const mock = device.transport as MockTransport;
  mock.onPacket((packet) => {
    if (packet.dir === 'out' && isWriteCommand([...packet.bytes])) writes.push([...packet.bytes]);
  });
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<i />' } }] });
  wrapper = mount(KeymapPage, { attachTo: document.body, global: { plugins: [router] } });
  await flushPromises();
  return { device, keymap, writes, mock };
}
const output = (label: string) => wrapper!.findAll('.kp__key').find((button) => button.find('.kp__label').text() === label)!;
const reset = () => wrapper!.findAll('button').find((button) => button.text().includes(t('keymap.restoreDefault')))!;

describe('Remap workspace', () => {
  it('browses without writes, selects a physical key by keyboard, searches/categories and assigns only the chosen output', async () => {
    const { device, keymap, writes, mock } = await open();
    const search = wrapper!.find('input[type="search"]');
    expect(wrapper!.findAll('.kaside [role="radio"]').map((button) => button.text())).toEqual(['Main', 'Fn1', 'Fn2', 'Fn3']);
    expect(wrapper!.find('.km-guide').text()).toContain('Restore default layer');
    await search.setValue('0x5');
    expect(output('B').attributes('disabled')).toBeDefined();
    expect(writes).toEqual([]);

    const key = device.keys.find((candidate) => candidate.name === 'A')!;
    await wrapper!.find(`[data-key="${key.id}"]`).trigger('keydown', { key: 'Enter' });
    expect(useSelectionStore().ids).toEqual([key.id]);
    expect(wrapper!.find('.km-head').text()).toContain('Editing: Main');
    await wrapper!.find('[role="tab"][data-id="navigation"]').trigger('click');
    expect((search.element as HTMLInputElement).value).toBe('');
    expect(wrapper!.find('[role="tab"][data-id="navigation"]').attributes('aria-selected')).toBe('true');
    await search.setValue('no such output');
    expect(wrapper!.find('.kp__empty').text()).toBe(t('picker.noResults'));
    await search.setValue('0x5');
    await search.trigger('focus');
    await output('B').trigger('mouseenter');
    await useSyncStore().flush();
    expect(writes).toEqual([]);
    await output('B').trigger('click');
    await useSyncStore().flush();
    await flushPromises();
    expect(keymap.values[0][key.id]).toBe(0x0005);
    expect(await mock.getKeycode(key, 0)).toBe(0x0005);
    expect(writes.length).toBeGreaterThan(0);
    expect(output('B').attributes('aria-pressed')).toBe('true');
  });

  it('reset reads the default diff and cancellation writes nothing; confirmation restores the captured layer', async () => {
    const { device, keymap, writes, mock } = await open();
    const key = device.keys.find((candidate) => candidate.name === 'A')!;
    keymap.applyKeycode([key.id], 0x0005);
    await useSyncStore().flush();
    const defaults = await keymap.computeDefaultDiff(0);
    expect(defaults.diffCount).toBeGreaterThan(0);
    writes.length = 0;
    await reset().trigger('click');
    await flushPromises();
    await vi.waitFor(() => expect(document.body.querySelector('[role="dialog"]')?.textContent).toContain('Restore default layer'));
    expect(writes).toEqual([]);
    const dialogButton = (text: string) => [...document.body.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find((button) => button.textContent?.includes(text))!;
    dialogButton('Cancel').click();
    await flushPromises();
    expect(writes).toEqual([]);
    expect(keymap.values[0][key.id]).toBe(0x0005);
    await reset().trigger('click');
    await vi.waitFor(() => expect(document.body.querySelector('[role="dialog"]')).not.toBeNull());
    keymap.activeLayer = 1;
    await flushPromises();
    dialogButton(t('keymap.restoreDefaultConfirm', { n: defaults.diffCount })).click();
    await useSyncStore().flush();
    await flushPromises();
    expect(keymap.values[0][key.id]).toBe(defaults.defaultCodes[key.id]);
    expect(await mock.getKeycode(key, 0)).toBe(defaults.defaultCodes[key.id]);
    expect(writes.length).toBeGreaterThan(0);
  });
});
