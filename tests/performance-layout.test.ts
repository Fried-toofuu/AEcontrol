// G2 compositions (DESIGN-SPEC-v0.3 "Required workspace composition"): Actuation Point = the reference's centred 760 px
// two-panel column with the existing secondary tuning controls below; Rapid Trigger = three primary panels. Behaviour
// (scope, edits, history, presets) stays covered by workbench.test.ts; this file pins the workspace composition.
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { flushPromises } from '@vue/test-utils';
import type { VueWrapper } from '@vue/test-utils';
import { PHYSICAL_KEYS } from '../src/protocol';
import type { PerfMode } from '../src/protocol';
import { mountPerformance } from './mountPerformance';
import { useDeviceStore } from '../src/stores/device';
import { useSelectionStore } from '../src/stores/selection';
import { usePerformanceStore } from '../src/stores/performance';
import { releasePoint, settingsFrom } from '../src/stores/live';

const id = (n: string) => PHYSICAL_KEYS.find((k) => k.name === n)!.id;
const Q = id('Q');
const W = id('W');

type Perf = ReturnType<typeof usePerformanceStore>;

let w: VueWrapper | null = null;
function teardown() {
  w?.unmount();
  w = null;
  document.body.innerHTML = '';
}
const setModeOf = (perf: Perf, keys: number[], mode: PerfMode) => {
  const values = { ...perf.values };
  for (const k of keys) values[k] = { ...values[k], mode };
  perf.values = values;
};
async function setup(select: number[], opts: { workspace?: 'actuation' | 'rt'; tweak?: (perf: Perf) => void } = {}) {
  const device = useDeviceStore();
  await device.connectDemo();
  const perf = usePerformanceStore();
  await perf.load();
  setModeOf(perf, [Q, W], 0);
  opts.tweak?.(perf);
  useSelectionStore().selectMany(select);
  ({ w } = await mountPerformance('travel', {}, { stubs: { KeyboardView: true }, workspace: opts.workspace ?? 'actuation' }));
  await flushPromises();
  return perf;
}
const q = (s: string) => document.body.querySelector(s);

describe('G2 Actuation Point composition', () => {
  beforeEach(() => setActivePinia(createPinia()));
  afterEach(() => {
    teardown();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('primary: Set Actuation Point + Visual Feedback in the centred reference column; presets below', async () => {
    await setup([W]);
    const grid = q('.grid')!;
    expect(grid.classList.contains('ws--actuation')).toBe(true);
    expect(q('.c-act .act')).not.toBeNull();
    expect(q('.c-feedback')).not.toBeNull();
    // the primary row is exactly the two reference panels (the std card joins only for standard keys)
    const direct = [...grid.children].filter((e) => e.classList.contains('card')).map((e) => e.className);
    expect(direct.some((c) => c.includes('c-act'))).toBe(true);
    expect(direct.some((c) => c.includes('c-feedback'))).toBe(true);
    expect(q('.c-presets .preset')).not.toBeNull();
    expect(q('.saved')).not.toBeNull();
    expect(q('.saved')!.previousElementSibling).toBe(grid);
    expect(q('.view-tools')!.previousElementSibling).toBe(q('.saved'));
  });

  it('keeps the workspace heading and selection actions in reading order between the keyboard and editors', async () => {
    await setup([W]);
    const board = q('.tk')!;
    const actions = q('.ws-head__actions')!;
    const heading = q('h2.ws-head__title')!;
    const primary = q('.c-act')!;
    const before = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(before(board, actions)).toBe(true);
    expect(before(board, heading)).toBe(true);
    expect(before(heading, actions)).toBe(true);
    expect(before(heading, primary)).toBe(true);
    expect(heading.parentElement).toBe(actions.parentElement);
    expect(q('.wb h1')).toBeNull();
    expect(q('.tk .scope')).not.toBeNull();
  });

  it('keeps metric, precision and depth controls in a keyboard-accessible disclosure below the editors', async () => {
    await setup([W]);
    const details = q('details.view-tools') as HTMLDetailsElement;
    expect(details.open).toBe(false);
    expect(details.querySelector('summary')?.textContent?.trim()).toBeTruthy();
    expect(details.querySelectorAll('[role="radio"]').length).toBe(3);
    expect(details.querySelectorAll('[role="switch"]').length).toBeGreaterThanOrEqual(1);
    details.open = true;
    const rt = details.querySelectorAll<HTMLButtonElement>('[role="radio"]')[1]!;
    rt.click();
    await flushPromises();
    expect(rt.getAttribute('aria-checked')).toBe('true');
    expect(rt.getAttribute('tabindex')).toBe('0');
  });

  it('secondary: the existing Mode, Rapid Trigger and Deadzones editors stay reachable below the primary row', async () => {
    await setup([W], { tweak: (p) => setModeOf(p, [W], 1) });
    expect(q('.ws-sub .c-mode .seg')).not.toBeNull();
    expect(q('.ws-sub .c-rt input')).not.toBeNull();
    expect(q('.ws-sub .c-dead input')).not.toBeNull();
  });

  it('Standard: the Standard card joins the composition and disappears when a key is Rapid Trigger', async () => {
    const perf = await setup([Q]);
    expect(q('.ws .std')).not.toBeNull();
    setModeOf(perf, [Q], 1);
    await flushPromises();
    expect(q('.ws .std')).toBeNull();
    expect(q('.ws-sub .c-rt')).not.toBeNull();
  });

  it('a selection of only unknown-mode keys shows the note and no editor cards', async () => {
    await setup([Q], { tweak: (p) => setModeOf(p, [Q], 7 as PerfMode) });
    expect(q('.grid .card')).toBeNull();
    expect(q('.grid .unknown')).not.toBeNull();
  });

  it('the Standard card text uses releasePoint (release shallower than the press point)', async () => {
    const perf = await setup([Q], { tweak: (p) => {
      p.values = { ...p.values, [Q]: { ...p.values[Q], normalPress: 2, rtFirstTouch: 2, normalRelease: 1.2 } };
    } });
    expect(releasePoint(settingsFrom(perf.values[Q]))).toBe(1.2);
    const card = q('.std')!;
    expect(card.querySelectorAll('.std__line').length).toBe(2);
  });

  it('release equal to actuation draws one line; a mixed selection shows min–max and follows the edit', async () => {
    const perf = await setup([Q, W], { tweak: (p) => {
      p.values = {
        ...p.values,
        [Q]: { ...p.values[Q], normalPress: 1, rtFirstTouch: 1, normalRelease: 0 },
        [W]: { ...p.values[W], normalPress: 2, rtFirstTouch: 2, normalRelease: 0 },
      };
    } });
    const card = () => q('.std')!;
    expect(card().textContent).toContain('1.0–2.0 mm');
    expect(card().querySelectorAll('.std__line').length).toBe(1);
    const before = card().querySelector('.std__line--act')!.getAttribute('y1');
    perf.values = { ...perf.values, [Q]: { ...perf.values[Q], normalPress: 0.5, rtFirstTouch: 0.5 } };
    await flushPromises();
    expect(card().textContent).toContain('0.5–2.0 mm');
    expect(card().querySelector('.std__line--act')!.getAttribute('y1')).not.toBe(before);
  });
});

describe('G2 Rapid Trigger composition', () => {
  beforeEach(() => setActivePinia(createPinia()));
  afterEach(() => {
    teardown();
    vi.restoreAllMocks();
  });

  it('three primary panels: Enable, Sensitivity, Continuous; presets below; no Actuation editor', async () => {
    await setup([W], { workspace: 'rt', tweak: (p) => setModeOf(p, [W], 1) });
    const grid = q('.grid')!;
    expect(grid.classList.contains('ws--rapid')).toBe(true);
    expect(q('.c-mode [role="switch"]')).not.toBeNull();
    expect(q('.c-rt input')).not.toBeNull();
    expect(q('.c-cont')).not.toBeNull();
    expect(q('.c-act')).toBeNull();
    expect(q('.c-dead')).toBeNull();
    expect(q('.c-presets .preset')).not.toBeNull();
  });

  it('the Enable switch turns Rapid Trigger on for the scope and off again', async () => {
    const perf = await setup([W], { workspace: 'rt' });
    const sw = q('.c-mode [role="switch"]') as HTMLElement;
    expect(sw.getAttribute('aria-checked')).toBe('false');
    sw.click();
    await flushPromises();
    expect(perf.values[W].mode).toBe(1);
    (q('.c-mode [role="switch"]') as HTMLElement).click();
    await flushPromises();
    expect(perf.values[W].mode).toBe(0);
  });
});

// jsdom does not implement media/container layout. These assertions pin the actual responsive rules;
// the native browser acceptance matrix measures board geometry, overflow and above-fold controls.
describe('Travel responsive layout rules', () => {
  const source = readFileSync('src/components/performance/TravelTab.vue', 'utf8');
  const css = source.slice(source.indexOf('<style scoped>'));

  it('keeps a wide Actuation column and numeric alternative beside the schematic', () => {
    expect(css).toMatch(/\.ws--actuation\s*\{[^}]*max-width:\s*1040px[^}]*grid-template-columns:\s*minmax\(0,\s*1\.25fr\)\s+minmax\(0,\s*1fr\)/);
    expect(css).toMatch(/\.act\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s+150px/);
    expect(css).toMatch(/\.act :deep\(\.te\)\s*\{[^}]*height:\s*186px/);
    expect(css).toMatch(/\.act :deep\(\.te__switch\)\s*\{[^}]*width:\s*104px[^}]*height:\s*186px/);
    expect(css).toMatch(/\.field__row\s*\{[^}]*flex-wrap:\s*wrap/);
    expect(css).not.toMatch(/\.act\s*\{[^}]*flex-wrap:\s*wrap/);
  });

  it('uses three Rapid panels on desktops, two at960 and one in narrow containers', () => {
    expect(css).toMatch(/\.ws--rapid\s*\{[^}]*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/);
    expect(css).toMatch(/@container\s*\(max-width:\s*900px\)\s*\{\s*\.ws-sub\s*\{[^}]*repeat\(2,/);
    expect(css).toMatch(/@container\s*\(max-width:\s*820px\)\s*\{\s*\.ws--actuation\s*\{[^}]*grid-template-columns:\s*1fr/);
    expect(css).toMatch(/@container\s*\(max-width:\s*760px\)\s*\{\s*\.ws--rapid\s*\{[^}]*repeat\(2,/);
    expect(css).toMatch(/@container\s*\(max-width:\s*560px\)\s*\{\s*\.grid\s*\{[^}]*grid-template-columns:\s*1fr/);
    expect(css).not.toMatch(/\.(?:wb|grid|editors)\s*\{[^}]*overflow(?:-y)?:\s*hidden/);
    expect(css).not.toMatch(/\b(?:transform:\s*scale|zoom:)\s*\(/);
  });
});
