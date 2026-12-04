import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import LightingPage from '../src/pages/LightingPage.vue';
import ColorPicker from '../src/components/ui/ColorPicker.vue';
import { useDeviceStore } from '../src/stores/device';
import { useLightingStore } from '../src/stores/lighting';
import { useSelectionStore } from '../src/stores/selection';
import { useSyncStore } from '../src/stores/sync';
import { setLocale } from '../src/i18n/locale';
import { themeChoice } from '../src/theme';

vi.setConfig({ testTimeout: 30000 });
let page: VueWrapper | null = null;
const originalTheme = themeChoice.value;
beforeEach(() => {
  setLocale('en');
  localStorage.clear();
  vi.stubGlobal('ResizeObserver', class {
    constructor(private cb: (entries: unknown[]) => void) {}
    observe() { this.cb([{ contentRect: { width: 700 } }]); }
    disconnect() {}
  });
  setActivePinia(createPinia());
});
afterEach(async () => {
  page?.unmount();
  page = null;
  await useDeviceStore().disconnect({ flush: false });
  await flushPromises();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  themeChoice.value = originalTheme;
  setLocale('vi');
  document.body.innerHTML = '';
});
async function open() {
  const device = useDeviceStore();
  await device.connectDemo('pro');
  (device.transport as unknown as { latencyMs: number }).latencyMs = 0;
  const lighting = useLightingStore();
  await lighting.load();
  page = mount(LightingPage, { attachTo: document.body });
  await flushPromises();
  lighting.stopLivePolling();
  await new Promise((resolve) => setTimeout(resolve, 250));
  await flushPromises();
  return { device, lighting, sync: useSyncStore(), selection: useSelectionStore() };
}
describe('G3 RGB workspace', () => {
  it('keeps device areas beside the complete board and separates colour and effect editors', async () => {
    const { device, lighting } = await open();
    const preview = page!.find('[data-testid="rgb-preview-layout"]');
    expect(preview.findAll('.wb__areas [role="tab"]').map((tab) => tab.attributes('data-id'))).toEqual(['keys', 'strip']);
    expect(preview.findAll('.kb__key')).toHaveLength(device.keys.length);
    expect(preview.findAll('.led')).toHaveLength(lighting.stripCustomColors.length);
    const colours = page!.find('[data-testid="rgb-colours-panel"]');
    expect(colours.find('.rgb-colour-draft .cp__sv').exists()).toBe(true);
    expect(colours.find('.col--own').exists()).toBe(true);
    expect(colours.findAll('.palette-swatch')).toHaveLength(8);
    const effects = page!.find('[data-testid="rgb-effects-panel"]');
    expect(effects.findAll('.col--tune [role="slider"]')).toHaveLength(2);
    expect(effects.findAll('.effect-btn')).toHaveLength(lighting.area0ModeCount);
    expect(page!.find('[data-testid="live-chip"]').text()).toContain('Simulated');
  });
  it('does not commit configuration on preview, focus, draft colour, area, theme, locale or leaving the workspace', async () => {
    const { lighting, selection } = await open();
    const actions = [vi.spyOn(lighting, 'applyBase'), vi.spyOn(lighting, 'applyPaletteColor'), vi.spyOn(lighting, 'applyKeyColors'), vi.spyOn(lighting, 'applyStripColors')];
    const before = JSON.stringify([lighting.area0Base, lighting.area1Base, lighting.area0Palette, lighting.area1Palette, lighting.area0Matrix, lighting.area1Matrix]);
    const draft = page!.find('.rgb-colour-draft').findComponent(ColorPicker);
    draft.vm.$emit('update:modelValue', '#123456');
    draft.vm.$emit('commit', '#123456');
    selection.selectMany([useDeviceStore().keys[0].id]);
    await page!.findAll('.effect-btn')[1].trigger('pointerover', { pointerType: 'mouse' });
    await page!.findAll('.effect-btn')[1].trigger('focusin');
    await page!.find('[role="tab"][data-id="strip"]').trigger('click');
    await page!.find('.led').trigger('click');
    themeChoice.value = 'light';
    setLocale('vi');
    await flushPromises();
    page!.unmount();
    page = null;
    expect(actions.every((action) => action.mock.calls.length === 0)).toBe(true);
    expect(JSON.stringify([lighting.area0Base, lighting.area1Base, lighting.area0Palette, lighting.area1Palette, lighting.area0Matrix, lighting.area1Matrix])).toBe(before);
  });
  it('applies the visible colour draft only to selected keys and retains unknown device effect IDs', async () => {
    const { lighting, selection, sync, device } = await open();
    const key = device.keys[0];
    selection.selectMany([key.id]);
    page!.find('.rgb-colour-draft').findComponent(ColorPicker).vm.$emit('update:modelValue', '#123456');
    await flushPromises();
    await page!.find('.own-actions button').trigger('click');
    await sync.flush();
    expect(lighting.keyCustomColors[key.id]).toMatchObject({ custom: true, colorHex: '#123456' });
    const unknown = page!.find('.effect-btn[data-n="20"]');
    expect(unknown.classes()).toContain('effect-btn--unknown');
    expect(unknown.attributes('aria-label')).toBe('Effect 20');
    expect(unknown.text()).not.toMatch(/Static|Wave|Reactive/);
    await unknown.trigger('click');
    await sync.flush();
    expect(lighting.area0Base.mode).toBe(19);
    await page!.find('[role="tab"][data-id="strip"]').trigger('click');
    expect(page!.findAll('.effect-btn')).toHaveLength(lighting.area1ModeCount);
    expect(lighting.area0Base.mode).toBe(19);
  });
});
