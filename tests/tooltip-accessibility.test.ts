import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import { h, nextTick } from 'vue';
import Tooltip from '../src/components/ui/Tooltip.vue';

let wrapper: VueWrapper;

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  wrapper?.unmount();
  document.body.innerHTML = '';
  vi.useRealTimers();
});

function mountTooltip() {
  wrapper = mount(Tooltip, {
    props: { text: 'Why this control is unavailable' },
    slots: { default: () => h('button', { 'aria-describedby': 'existing-help' }, 'Control') },
    attachTo: document.body,
  });
  return wrapper.get('button');
}

async function openTooltip() {
  vi.advanceTimersByTime(350);
  await nextTick();
  return wrapper.get('[role="tooltip"]').attributes('id')!;
}

it('describes the focused control and preserves its existing help through Escape and disable', async () => {
  const button = mountTooltip();
  await button.trigger('focusin');
  const id = await openTooltip();
  expect(button.attributes('aria-describedby')?.split(/\s+/)).toEqual(['existing-help', id]);
  await button.trigger('keydown', { key: 'Escape' });
  expect(wrapper.find('[role="tooltip"]').exists()).toBe(false);
  expect(button.attributes('aria-describedby')).toBe('existing-help');
  await button.trigger('focusin');
  await openTooltip();
  await wrapper.setProps({ disabled: true });
  expect(button.attributes('aria-describedby')).toBe('existing-help');
});

it('keeps keyboard help open after the pointer leaves and removes it on blur', async () => {
  const button = mountTooltip();
  await wrapper.trigger('pointerenter');
  await button.trigger('focusin');
  await openTooltip();
  await wrapper.trigger('pointerleave');
  expect(wrapper.find('[role="tooltip"]').exists()).toBe(true);
  await button.trigger('focusout');
  expect(wrapper.find('[role="tooltip"]').exists()).toBe(false);
  expect(button.attributes('aria-describedby')).toBe('existing-help');
});

it('retains hovered help after blur and removes only its own description on unmount', async () => {
  const button = mountTooltip();
  await wrapper.trigger('pointerenter');
  await button.trigger('focusin');
  const id = await openTooltip();
  await button.trigger('focusout');
  expect(wrapper.find('[role="tooltip"]').exists()).toBe(true);
  button.element.setAttribute('aria-describedby', `existing-help ${id} later-help`);
  wrapper.unmount();
  expect(button.element.getAttribute('aria-describedby')).toBe('existing-help later-help');
});

it('describes a hovered control and stays open when the pointer moves onto the bubble', async () => {
  const button = mountTooltip();
  await wrapper.trigger('pointerenter');
  vi.advanceTimersByTime(349);
  await nextTick();
  expect(wrapper.find('[role="tooltip"]').exists()).toBe(false);
  vi.advanceTimersByTime(1);
  await nextTick();
  const bubble = wrapper.get('[role="tooltip"]');
  const id = bubble.attributes('id')!;
  expect(button.attributes('aria-describedby')?.split(/\s+/)).toEqual(['existing-help', id]);
  wrapper.element.dispatchEvent(new MouseEvent('pointerleave', { relatedTarget: bubble.element }));
  await nextTick();
  await bubble.trigger('pointerenter');
  expect(wrapper.find('[role="tooltip"]').exists()).toBe(true);
  bubble.element.dispatchEvent(new MouseEvent('pointerleave', { relatedTarget: button.element }));
  await nextTick();
  expect(wrapper.find('[role="tooltip"]').exists()).toBe(true);
  await wrapper.trigger('pointerleave');
  expect(wrapper.find('[role="tooltip"]').exists()).toBe(false);
  expect(button.attributes('aria-describedby')).toBe('existing-help');
});

it('moves the description with focus between slotted controls without closing or duplicating it', async () => {
  wrapper = mount(Tooltip, {
    props: { text: 'Shared help' },
    slots: { default: () => [h('button', 'First'), h('button', { 'aria-describedby': 'second-help' }, 'Second')] },
    attachTo: document.body,
  });
  const [first, second] = wrapper.findAll('button');
  (first!.element as HTMLButtonElement).focus();
  const id = await openTooltip();
  expect(first!.attributes('aria-describedby')).toBe(id);
  (second!.element as HTMLButtonElement).focus();
  await nextTick();
  expect(wrapper.find('[role="tooltip"]').exists()).toBe(true);
  expect(first!.attributes('aria-describedby')).toBeUndefined();
  expect(second!.attributes('aria-describedby')).toBe(`second-help ${id}`);
  await second!.trigger('focusin');
  expect(second!.attributes('aria-describedby')).toBe(`second-help ${id}`);
  (second!.element as HTMLButtonElement).blur();
  await nextTick();
  expect(wrapper.find('[role="tooltip"]').exists()).toBe(false);
  expect(second!.attributes('aria-describedby')).toBe('second-help');
});

it('cancels a pending bubble after both pointer and focus leave', async () => {
  const button = mountTooltip();
  await wrapper.trigger('pointerenter');
  await button.trigger('focusin');
  vi.advanceTimersByTime(200);
  await wrapper.trigger('pointerleave');
  await button.trigger('focusout');
  vi.advanceTimersByTime(500);
  await nextTick();
  expect(wrapper.find('[role="tooltip"]').exists()).toBe(false);
  expect(button.attributes('aria-describedby')).toBe('existing-help');
});
