import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { flushPromises, type VueWrapper } from '@vue/test-utils';
import { mountPerformance } from './mountPerformance';
import { useDeviceStore } from '../src/stores/device';
import { useSelectionStore } from '../src/stores/selection';
import { useAdvancedStore } from '../src/stores/advanced';
import { usePerformanceStore } from '../src/stores/performance';
import PairEditor from '../src/components/advanced/PairEditor.vue';
import type { MockTransport } from '../src/protocol';
import { locale } from '../src/i18n/locale';
import { t } from '../src/i18n/vi';

let w: VueWrapper | null = null;
beforeEach(() => {
  setActivePinia(createPinia());
  locale.value = 'en';
  vi.stubGlobal('ResizeObserver', class {
    observe() {} disconnect() {}
  });
});
afterEach(() => { w?.unmount(); w = null; document.body.innerHTML = ''; vi.unstubAllGlobals(); vi.restoreAllMocks(); });

async function setup(tab: 'advanced' | 'switch') {
  const device = useDeviceStore();
  await device.connectDemo();
  await Promise.all([useAdvancedStore().load(), usePerformanceStore().load()]);
  const mock = device.transport as MockTransport;
  const writes = [vi.spyOn(mock, 'setDks'), vi.spyOn(mock, 'setMpt'), vi.spyOn(mock, 'setSocdPair'), vi.spyOn(mock, 'setPerformance'), vi.spyOn(mock, 'commit')];
  const mounted = await mountPerformance(tab);
  w = mounted.w;
  await flushPromises();
  return { ...mounted, device, writes, sel: useSelectionStore() };
}

describe('Advanced and Switch workspace composition', () => {
  it('keeps the complete board before the Advanced title and both real assignment panels', async () => {
    const { w, device, writes, sel } = await setup('advanced');
    const workspace = w.find('.advtab');
    expect(workspace.findAll('.cap')).toHaveLength(device.keys.length);
    expect(workspace.findAll('.cols > .card')).toHaveLength(2);
    expect(workspace.findAll('.type').map((b) => b.attributes('data-type'))).toEqual(['DKS', 'MPT', 'SOCD', 'RS']);
    expect(workspace.find('.tk').element.compareDocumentPosition(workspace.find('.workspace-heading h2').element) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    sel.selectMany([0]);
    await workspace.find('.type').trigger('focus');
    await workspace.find('.type').trigger('mouseenter');
    locale.value = 'vi';
    await flushPromises();
    writes.forEach((spy) => expect(spy).not.toHaveBeenCalled());
  });

  it('keeps changed pair drafts on Cancel and discards only after the existing confirmation', async () => {
    const { w, writes } = await setup('advanced');
    await w.find('[data-type="SOCD"]').trigger('click');
    const editor = w.findComponent(PairEditor);
    editor.vm.$emit('update:modelValue', { ...editor.props('modelValue'), delay: 12 });
    await flushPromises();
    expect(w.find('.draft-state').text()).toBe('Unsaved draft');
    const cancel = () => w.findAll('.ed__foot button').find((b) => b.text() === t('advanced.cancel'))!;
    await cancel().trigger('click');
    await flushPromises();
    let dialog = document.querySelector('[role="dialog"]')!;
    const keep = [...dialog.querySelectorAll('button')].find((b) => b.textContent?.includes(t('advanced.discardKeep')))!;
    keep.click();
    await flushPromises();
    expect(w.findComponent(PairEditor).props('modelValue').delay).toBe(12);
    await cancel().trigger('click');
    await flushPromises();
    dialog = document.querySelector('[role="dialog"]')!;
    [...dialog.querySelectorAll('button')].find((b) => b.textContent?.includes(t('advanced.discardDo')))!.click();
    await flushPromises();
    expect(w.find('.editor').exists()).toBe(false);
    expect(w.find('.cols').exists()).toBe(true);
    writes.forEach((spy) => expect(spy).not.toHaveBeenCalled());
  });

  it('retains DKS validation and exposes the problem without committing an empty output', async () => {
    const { w, sel, device, writes } = await setup('advanced');
    sel.selectMany([device.keys.find((k) => k.name === 'W')!.id]);
    await flushPromises();
    await w.find('[data-add="DKS"]').trigger('click');
    const save = w.findAll('.ed__foot button').find((b) => b.text() === t('advanced.save'))!;
    await save.trigger('click');
    expect(w.find('.ed__problem').text()).toBe(t('advanced.errDksEmpty'));
    expect(w.find('.draft-state').exists()).toBe(true);
    writes.forEach((spy) => expect(spy).not.toHaveBeenCalled());
  });

  it('shows fitted switch names and scope, and selecting a group only enables the existing guarded picker', async () => {
    const { w, device, writes } = await setup('switch');
    expect(w.findAll('.cap')).toHaveLength(device.keys.length);
    expect(w.find('.switch-heading').text()).toContain(t('ptab.scopeBoard'));
    expect(w.find('.swp').text()).toContain(t('swp.mapSub'));
    const change = () => w.find('.swc__foot button');
    expect(change().attributes('disabled')).toBeDefined();
    await w.find('.swp__row').trigger('click');
    await flushPromises();
    expect(w.find('.swc__name').text()).toBe(w.find('.swp__name').text());
    expect(change().attributes('disabled')).toBeUndefined();
    await change().trigger('click');
    await flushPromises();
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    writes.forEach((spy) => expect(spy).not.toHaveBeenCalled());
  });
});
