<script lang="ts">
// Keep the established component export for callers that derive the initial link state.
export { deriveRtLinked } from './edit-mapping';
</script>

<script setup lang="ts">
// Hành trình (the Travel tab of the Performance page, DESIGN E §3.6) — reference implementation of the per-key page
// pattern (docs/ARCHITECTURE.md), laid out as a workbench: view tools (in the page's toolbar) → keyboard → scope bar →
// the editor cards. With nothing selected the editors work on every key. Kept alive while the user visits the other tabs:
// its window listeners and the profile hook follow activation, and its view tools are shown only while it is open.
import { computed, inject, nextTick, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, useId, watch } from 'vue';
import { useRouter } from 'vue-router';
import { IconAlertTriangle, IconFlask, IconInfoCircle, IconLink, IconLinkOff, IconLock, IconRefresh, IconX } from '@tabler/icons-vue';
import KeyboardView from '../keyboard/KeyboardView.vue';
import TabKeyboard from '../keyboard/TabKeyboard.vue';
import type { LegendItem } from '../keyboard/SelectionBar.vue';
import TravelEditor from './TravelEditor.vue';
import StdCycleCard from './StdCycleCard.vue';
import InfoTip from '../ui/InfoTip.vue';
import Card from '../ui/Card.vue';
import Segmented from '../ui/Segmented.vue';
import Button from '../ui/Button.vue';
import IconButton from '../ui/IconButton.vue';
import Dialog from '../ui/Dialog.vue';
import Slider from '../ui/Slider.vue';
import Switch from '../ui/Switch.vue';
import NumberField, { decimalsFor, formatMm } from '../ui/NumberField.vue';
import { onRadioGroupKey, radioTabindex } from '../../composables/radioGroup';
import AnimatedNumber from '../ui/AnimatedNumber.vue';
import { useDeviceStore } from '../../stores/device';
import { useSelectionStore } from '../../stores/selection';
import { useHistoryStore } from '../../stores/history';
import { useCalibrationStore } from '../../stores/calibration';
import { LIMITS, PRESETS, actuationOf, isKnownMode, perfMinMm, rangeMm, usePerformanceStore } from '../../stores/performance';
import type { KeptField, KeptNotice, PerfEdit } from '../../stores/performance';
import { USER_PRESET_MAX, USER_PRESET_NAME_MAX, useUserPresetsStore } from '../../stores/userPresets';
import type { UserPreset } from '../../stores/userPresets';
import { releasePoint, settingsFrom } from '../../stores/live';
import { isRtMode, supportsIntervalRt } from '../../protocol';
import type { Performance, PerfMode, PhysicalKey } from '../../protocol';
import { revealAboveToast, useToast } from '../ui/toast';
import { t } from '../../i18n/vi';
import { foundationText as ft } from '../../i18n/foundation';
import type { MessageKey } from '../../i18n/vi';
import type { SubLine } from '../keyboard/Keycap.vue';
import { TRAVEL_VIEW } from './travel-view';
import { deriveRtLinked, actuationPatch, stepActuationPatch, modeRtPatch, continuousPatch, sensitivityPatch, stepSensitivityPatch, deadzonePatch, stepDeadzonePatch } from './edit-mapping';
import { actBadge, actBadgeIcon, actBadgeTitle, actFill, actSublabel, actuationLegend, capDecimals, fmtMm, uncalFlagFor } from '../../data/keycapActuation';

type Metric = 'actuation' | 'rt' | 'deadzone';

const device = useDeviceStore();
const sel = useSelectionStore();
const perf = usePerformanceStore();
const history = useHistoryStore();
const userPresets = useUserPresetsStore();
const router = useRouter();
const toast = useToast();
const isGeneric = computed(() => device.support === 'generic');
defineOptions({ name: 'TravelTab' });

/** The workspace intent (Actuation Point / Rapid Trigger) set by the navigation; it chooses the composition. */
const metric = inject(TRAVEL_VIEW, ref<Metric>('actuation'));
const workspace = computed<'actuation' | 'rt'>(() => (metric.value === 'rt' ? 'rt' : 'actuation'));
/** The keyboard's metric view: the workspace's own by default; the small chips may inspect another without leaving. */
const view = ref<Metric>(metric.value);
watch(metric, (m) => { view.value = m; }, { immediate: true });
const modeOn = computed(() => anyRt.value);
const modeMixed = computed(() => mode.value === null && recs.value.length > 0);
const METRIC_TONE: Record<Metric, string> = {
  actuation: 'var(--m-actuation)',
  rt: 'var(--m-press)',
  deadzone: 'var(--m-deadzone)',
};
const METRICS: { id: Metric; label: MessageKey }[] = [
  { id: 'actuation', label: 'perf.metricActuation' },
  { id: 'rt', label: 'perf.metricRt' },
  { id: 'deadzone', label: 'perf.metricDeadzone' },
];
const metricTip = computed(() =>
  view.value === 'actuation' ? t('perf.rtBadgeHint') : view.value === 'rt' ? t('perf.rtViewHint') : t('perf.deadzoneViewHint'),
);

// Display preference only (never sent to the keyboard).
const SHADING_KEY = 'ae64.perf.depthShading';
function loadShading(): boolean {
  try {
    return localStorage.getItem(SHADING_KEY) === '1';
  } catch {
    return false;
  }
}
const depthShading = ref(loadShading());
watch(depthShading, (on) => {
  try {
    localStorage.setItem(SHADING_KEY, on ? '1' : '0');
  } catch {
    // ignore storage error
  }
});

// Fine step preference (DESIGN FST §2): on by default, remembered per computer, never sent to the keyboard.
const FINE_STEP_KEY = 'ae64.perf.fineStep';
function loadFineStep(): boolean {
  try {
    return localStorage.getItem(FINE_STEP_KEY) !== '0';
  } catch {
    return true;
  }
}
const fineStep = ref(loadFineStep());
const fineStepDescId = useId();
const lowActId = useId();
const lowRtId = useId();
watch(fineStep, (on) => {
  try {
    localStorage.setItem(FINE_STEP_KEY, on ? '1' : '0');
  } catch {
    // ignore storage error
  }
});
const PRESET_TEXT: Record<(typeof PRESETS)[number]['id'], [MessageKey, MessageKey]> = {
  typing: ['perf.presetTyping', 'perf.presetTypingDesc'],
  gaming: ['perf.presetGaming', 'perf.presetGamingDesc'],
  sensitive: ['perf.presetSensitive', 'perf.presetSensitiveDesc'],
};

// The editor columns never get shorter while the user stays on the page at the same width (the RT column coming and
// going must not make the dock jump); they only grow. Reset when their own width changes (window resize or folding the
// sidebar: the layout differs) and on a profile change.
const gridEl = ref<HTMLElement | null>(null);
const gridMinH = ref(0);
let gridWidth: number | null = null; // the width the held height was measured at
let gridObserver: ResizeObserver | null = null;
if (typeof ResizeObserver !== 'undefined') {
  gridObserver = new ResizeObserver((entries) => {
    for (const e of entries) {
      const w = Math.round(e.borderBoxSize?.[0]?.inlineSize ?? e.contentRect.width);
      if (gridWidth !== null && w !== gridWidth) {
        gridWidth = null;
        // This height was laid out under the old min-height: measure again, from the next frame rather than inside
        // this callback (re-observing here makes the browser report a "ResizeObserver loop" error).
        requestAnimationFrame(resetGridMinH);
        return;
      }
      gridWidth = w;
      const h = e.borderBoxSize?.[0]?.blockSize ?? e.contentRect.height;
      gridMinH.value = Math.max(gridMinH.value, h); // exact: rounding up would grow the grid and notify again
    }
  });
}
/** Forget the held height and measure again (re-observing delivers a fresh initial measurement). */
function resetGridMinH() {
  gridMinH.value = 0;
  gridWidth = null;
  if (gridObserver && gridEl.value) {
    gridObserver.unobserve(gridEl.value);
    gridObserver.observe(gridEl.value);
  }
}
watch(gridEl, (el, old) => {
  if (old) gridObserver?.unobserve(old);
  if (el) {
    gridMinH.value = 0; // a freshly mounted grid (after load / reload) measures itself
    gridWidth = null;
    gridObserver?.observe(el);
  }
});
let lastWidth = window.innerWidth;
function onWindowResize() {
  if (window.innerWidth === lastWidth) return;
  lastWidth = window.innerWidth;
  resetGridMinH();
}

/**
 * Esc returns to "all keys" (KeyboardView clears the selection and already skips dialogs and text/number fields).
 * While a calibration runs the key is marked handled before KeyboardView sees it, so the scope stays as it is.
 */
function onEscCapture(e: KeyboardEvent) {
  if (e.key === 'Escape' && (useCalibrationStore().phase !== 'idle' || device.calibrationLocked())) e.preventDefault();
}

let offProfile: (() => void) | null = null;
/** Open (mounted outside a KeepAlive, or the active tab): listeners on, view tools shown. */
const active = ref(false);
function activate() {
  if (active.value) return; // the first onActivated follows onMounted
  active.value = true;
  void perf.load(); // a no-op unless the profile changed while the tab was hidden
  offProfile = device.onProfileChanged(() => {
    resetGridMinH();
    void perf.load(true);
  });
  onWindowResize(); // the window may have been resized while the tab was hidden
  window.addEventListener('resize', onWindowResize);
  window.addEventListener('keydown', onEscCapture, true);
}
function deactivate() {
  if (!active.value) return;
  active.value = false;
  offProfile?.();
  offProfile = null;
  window.removeEventListener('resize', onWindowResize);
  window.removeEventListener('keydown', onEscCapture, true);
}
onMounted(activate);
onActivated(activate);
onDeactivated(deactivate);
onBeforeUnmount(() => {
  deactivate();
  gridObserver?.disconnect();
  dismissUndoToast();
});

const fstEl = ref<HTMLElement | null>(null);
const viewTools = ref<HTMLDetailsElement | null>(null);
const keptEl = ref<HTMLElement | null>(null);
const KEPT_FOCUSABLE = 'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"]):not(:disabled)';
watch(() => perf.keptNotices.length, async (len, prev) => {
  if (len > 0 || !prev) return;
  const activeEl = document.activeElement;
  if (!activeEl || !keptEl.value?.contains(activeEl)) return;
  await nextTick();
  const target = fstEl.value?.querySelector<HTMLElement>('[role="switch"]')
    ?? gridEl.value?.querySelector<HTMLElement>(KEPT_FOCUSABLE);
  if (target && viewTools.value?.contains(target)) {
    viewTools.value.open = true;
    await nextTick();
  }
  target?.focus();
});

const decimals = computed(() => capDecimals(device.rtPrecision));
const minMm = computed(() => perfMinMm(device.rtPrecision));
const stepMm = computed(() => (decimals.value === 3 && fineStep.value ? 0.001 : 0.01));
const sliderText = (v: number) => `${formatMm(v, decimals.value)} mm`;
const KEPT_FIELD_LABEL: Record<KeptField, MessageKey> = {
  act: 'perf.actuation',
  rtPress: 'perf.rtPress',
  rtRelease: 'perf.rtRelease',
};
const keptText = (n: KeptNotice) => t('perf.kept', {
  field: t(KEPT_FIELD_LABEL[n.field]),
  got: fmtMm(n.got, decimals.value),
  wanted: fmtMm(n.wanted, decimals.value),
  n: n.ids.length,
});
/** Editor value text: 2 decimals unless the value needs the third. */
const fmtEdit = (v: number) => formatMm(v, decimals.value);
const fmt = (v: number): string => fmtMm(v, decimals.value);

// ----- keyboard (the Actuation view's caps are shared with the Overview page: data/keycapActuation.ts)
function sublabel(k: PhysicalKey): string | SubLine[] | undefined {
  const p = perf.values[k.id];
  if (!p) return undefined;
  switch (view.value) {
    case 'actuation': return actSublabel(p, decimals.value);
    case 'rt':
      return isRtMode(p.mode)
        ? [{ text: `↓${fmt(p.rtPress)}`, tone: 'var(--m-press)' }, { text: `↑${fmt(p.rtRelease)}`, tone: 'var(--m-release)' }]
        : '—';
    case 'deadzone': return [{ text: `↑${fmt(p.pressDeadStroke)}`, tone: 'var(--m-deadzone)' }, { text: `↓${fmt(p.releaseDeadStroke)}`, tone: 'var(--m-deadzone)' }];
  }
}
/** Rapid Trigger keys carry an "RT" tag in the actuation view; the full numbers are in its title. */
function badge(k: PhysicalKey): string | undefined {
  const p = perf.values[k.id];
  return p && view.value === 'actuation' ? actBadge(p) : undefined;
}
function badgeIcon(k: PhysicalKey) {
  const p = perf.values[k.id];
  return p ? actBadgeIcon(p) : undefined;
}
// The keycap legend of the active chip (DESIGN B §3.4). "If any" items look at every loaded key, not only the selection,
// with the same tests as badge() / sublabel() / badgeIcon() so an item is listed exactly when a keycap shows it.
function legendFor(m: Metric): LegendItem[] | undefined {
  if (perf.loading || perf.loadError) return undefined;
  const recs = device.keys.map((k) => perf.values[k.id]).filter(Boolean);
  if (!recs.length) return undefined;
  if (m === 'actuation') return actuationLegend(recs, isGeneric.value ? 0 : perf.needsCal.length);
  const known = recs.filter((p) => isKnownMode(p.mode));
  const items: LegendItem[] = [];
  if (m === 'rt') {
    items.push({ glyph: '↓', tone: 'var(--m-press)', text: t('perf.showsRtPress') });
    items.push({ glyph: '↑', tone: 'var(--m-release)', text: t('perf.showsRtRelease') });
    if (recs.some((p) => !isRtMode(p.mode))) items.push({ glyph: '—', text: t('perf.showsRtOff') });
  } else {
    items.push({ glyph: '↑', tone: 'var(--m-deadzone)', text: t('perf.showsDzTop') });
    items.push({ glyph: '↓', tone: 'var(--m-deadzone)', text: t('perf.showsDzBottom') });
  }
  if (known.length < recs.length) items.push({ sample: 'lock', label: t('perf.showsLockedGlyph'), text: t('perf.showsLocked'), tone: METRIC_TONE[m] });
  if (!isGeneric.value && perf.needsCal.length) items.push({ sample: 'flag', label: t('sel.flaggedGlyph'), text: t('sel.flagged') });
  return items;
}
const shows = computed(() => legendFor(view.value));
/** The other chips' legends: the bar keeps one row count across chips. */
const showsAlt = computed(() => METRICS.filter((m) => m.id !== view.value).map((m) => legendFor(m.id)).filter((l): l is LegendItem[] => !!l));
const uncalFlag = (k: PhysicalKey) => (isGeneric.value ? undefined : uncalFlagFor(perf.needsCal, k.id));
function badgeTitle(k: PhysicalKey): string | undefined {
  const p = perf.values[k.id];
  if (!p) return undefined;
  // the lock's reason in every view; the RT numbers only where the RT tag is drawn (the Actuation view)
  return isKnownMode(p.mode) && view.value !== 'actuation' ? undefined : actBadgeTitle(p, decimals.value);
}
function fill(k: PhysicalKey): number | undefined {
  const p = perf.values[k.id];
  return p && depthShading.value && view.value === 'actuation' ? actFill(p) : undefined;
}

// ----- scope: the selection, or every key of the connected keyboard when nothing is selected
const scoped = computed(() => sel.count > 0);
/** A board outside the write allow-list (WHOLE P3): the tab says so and offers no edit, as Keymap and Lighting do. */
const ro = computed(() => !device.boardAllowed);
/** Keys in scope that are loaded; keys in a firmware mode we do not know are shown but never edited (store.apply skips them). */
const loadedIds = computed(() => (scoped.value ? sel.ids : device.keys.map((k) => k.id)).filter((id) => perf.values[id]));
const hasKeys = computed(() => loadedIds.value.length > 0);
const ids = computed(() => loadedIds.value.filter((id) => isKnownMode(perf.values[id].mode)));
const unknownCount = computed(() => loadedIds.value.length - ids.value.length);
const recs = computed<Performance[]>(() => ids.value.map((id) => perf.values[id]));
const SCOPE_NAMES = 8;
const scopeNames = computed(() => {
  const names = loadedIds.value.map((id) => device.legend(device.keys[id]));
  return names.length > SCOPE_NAMES ? `${names.slice(0, SCOPE_NAMES).join(' ')} …` : names.join(' ');
});

// Deep-values note (DESIGN CSW §8): legends of keys with values above their switch's travel, first 8 then "+n".
const DEEP_SHOWN = 8;
const deepKeyNames = computed(() => {
  const set = new Set(perf.deepKeys);
  const legends = device.keys.filter((k) => set.has(k.id)).map((k) => device.legend(k));
  const rest = legends.length - DEEP_SHOWN;
  return legends.slice(0, DEEP_SHOWN).join(', ') + (rest > 0 ? ` +${rest}` : '');
});
function fixDeep() {
  if (ro.value) return;
  perf.fixDeepTravel();
}

// RT link: derived from the scope, re-derived whenever it changes; a click overrides it until then.
const rtLinkOverride = ref<boolean | null>(null);
const rtLinked = computed(() => rtLinkOverride.value ?? deriveRtLinked(recs.value, isRtMode));
watch(() => ids.value.join(','), () => { rtLinkOverride.value = null; });

function summary(get: (p: Performance) => number, list: Performance[] = recs.value): { value: number | null; range: [number, number] } {
  const vs = list.map(get);
  if (!vs.length) return { value: null, range: [0, 0] };
  const lo = Math.min(...vs);
  const hi = Math.max(...vs);
  return { value: hi - lo < 0.0005 ? lo : null, range: [lo, hi] };
}
/** Standard (0) or Rapid Trigger (1, either flavour) for the Segmented control. */
const mode = computed<PerfMode | null>(() => {
  const m = new Set(recs.value.map((p): PerfMode => (isRtMode(p.mode) ? 1 : 0)));
  return m.size === 1 ? [...m][0] : null;
});
const anyRt = computed(() => recs.value.some((p) => isRtMode(p.mode)));
/** Continuous RT can be turned off on protocol ≥ 1.3.0.0 (factory driver rule), or where a key already is in mode 2. */
const intervalRt = computed(() => supportsIntervalRt(device.version) || recs.value.some((p) => p.mode === 2));
/** Continuous RT across the RT keys in scope: true (all mode 1), false (all mode 2), null (mixed / none). */
const continuous = computed<boolean | null>(() => {
  const m = new Set(recs.value.filter((p) => isRtMode(p.mode)).map((p) => p.mode));
  return m.size === 1 ? m.has(1) : null;
});
/** The Standard card takes the RT card's slot, only when every key in scope is Standard (neither card when mixed). */
const stdShown = computed(() => recs.value.length > 0 && mode.value === 0);
const maxTravel = computed(() => (recs.value.length ? Math.min(...recs.value.map(rangeMm)) : 3.31));
const act = computed(() => summary(actuationOf));
const stdRelease = computed(() => summary((p) => releasePoint(settingsFrom(p))));
// U-13: over the keys in an RT mode only (a Standard key's hidden RT values are not edited here, and would read "mixed")
const rtRecs = computed(() => recs.value.filter((p) => isRtMode(p.mode)));
const rtPress = computed(() => summary((p) => p.rtPress, rtRecs.value));
const rtRelease = computed(() => summary((p) => p.rtRelease, rtRecs.value));
const LOW_MM = 0.05;
const lowAct = computed(() => recs.value.length > 0 && act.value.range[0] < LOW_MM - 1e-9);
const lowRt = computed(() => rtRecs.value.length > 0 && (rtPress.value.range[0] < LOW_MM - 1e-9 || rtRelease.value.range[0] < LOW_MM - 1e-9));
const deadTop = computed(() => summary((p) => p.pressDeadStroke));
const deadBottom = computed(() => summary((p) => p.releaseDeadStroke));
const deadFields = computed(() => [
  { field: 'pressDeadStroke' as const, label: t('perf.deadTop'), s: deadTop.value },
  { field: 'releaseDeadStroke' as const, label: t('perf.deadBottom'), s: deadBottom.value },
]);

// ----- undo toast: "Đã áp dụng cho N phím · Hoàn tác". Hoàn tác is the history store's own undo (the same as Ctrl+Z).
// An undo toast lives only while its entry is on top of the undo stack, and there is at most one on the page.
let gestureKeys = 0; // keys changed by the slider drag in progress (all-keys scope), announced when it ends
let undoToast: { toastId: number; entry: number } | null = null;
function dismissUndoToast() {
  if (undoToast) toast.dismiss(undoToast.toastId);
  undoToast = null;
}
// A scoped edit, Ctrl+Z / redo, a profile reload or a history clear change the top entry: the toast no longer names it.
const stopUndoWatch = watch(() => history.undoId, (id) => {
  if (undoToast && undoToast.entry !== id) dismissUndoToast();
}, { flush: 'sync' });
onBeforeUnmount(stopUndoWatch);
/** Show a toast whose Hoàn tác undoes the entry on top now. A repeated step on the same (coalesced) entry keeps its toast. */
function showUndoToast(text: string, kind: 'success' | 'info' = 'success') {
  const entry = history.undoId;
  if (entry === null) return;
  if (undoToast?.entry === entry && toast.items.value.some((x) => x.id === undoToast!.toastId)) return;
  dismissUndoToast();
  const run = () => { if (history.undoId === entry) history.undo(); };
  undoToast = { toastId: toast.show(text, kind, undefined, { label: t('history.undo'), run }), entry };
}
/** Every edit of the page: perf.apply, then the all-keys toast. Slider gestures announce when they end. */
function edit(targets: number[], patch: (p: Performance) => Partial<PerfEdit>, what: string, coalesce?: string, gesture = false) {
  if (ro.value) return;
  const n = perf.apply(targets, patch, what, coalesce);
  if (!n || scoped.value) return;
  if (gesture) gestureKeys = n;
  else showUndoToast(t('perf.appliedAll', { n }));
}
function endGesture() {
  if (!gestureKeys) return;
  const n = gestureKeys;
  gestureKeys = 0;
  showUndoToast(t('perf.appliedAll', { n }));
}

// ----- edits (every edit goes through perf.apply → history + sync)
function setMode(m: PerfMode | null) {
  if (m === null) return;
  // Turning RT on keeps a key's Continuous setting if it is already RT; new RT keys start continuous (mode 1).
  // A key whose mode family changes carries the actuation it showed into both fields (one actuation point for Standard and RT).
  edit(
    ids.value,
    (p) => modeRtPatch(p, m !== 0),
    t('perf.mode'),
  );
}
function setContinuous(on: boolean) {
  edit(ids.value.filter((id) => isRtMode(perf.values[id].mode)), () => continuousPatch(on), t('perf.continuous'));
}
/** Relative step from a mixed field: each key moves one step from its own value (the store clamps). */
function stepActuation(d: number) {
  edit(
    ids.value,
    (p) => stepActuationPatch(p, d),
    t('perf.actuation'),
    'step-act',
  );
}
function stepRt(which: 'rtPress' | 'rtRelease', d: number) {
  edit(
    ids.value.filter((id) => isRtMode(perf.values[id].mode)),
    (p) => stepSensitivityPatch(p, which, d, rtLinked.value),
    t('perf.rt'),
    `step-rt-${which}`,
  );
}
function setActuation(v: number, gesture = true) {
  edit(ids.value, () => actuationPatch(v), t('perf.actuation'), gesture ? 'act' : 'nf-act', gesture);
}
function setRt(which: 'rtPress' | 'rtRelease', v: number, gesture = true) {
  const patch = sensitivityPatch(which, v, rtLinked.value);
  edit(ids.value.filter((id) => isRtMode(perf.values[id].mode)), () => patch, t('perf.rt'), gesture ? `rt-${which}` : `nf-rt-${which}`, gesture);
}
function setDead(which: 'pressDeadStroke' | 'releaseDeadStroke', v: number, gesture = true) {
  edit(ids.value, () => deadzonePatch(which, v), t('perf.deadzones'), gesture ? `dz-${which}` : `nf-dz-${which}`, gesture);
}
function stepDead(which: 'pressDeadStroke' | 'releaseDeadStroke', d: number) {
  edit(ids.value, (p) => stepDeadzonePatch(p, which, d), t('perf.deadzones'), `step-dz-${which}`);
}

const modeOptions = computed(() => [
  { value: 0 as PerfMode, label: t('perf.modeStandard') },
  { value: 1 as PerfMode, label: t('perf.modeRt') },
]);

// ----- presets: apply to the current scope (one perf.apply = one history entry)
function presetApplied(name: string, n: number) {
  const text = t('perf.presetApplied', { name, n: ids.value.length });
  if (n) showUndoToast(text);
  else toast.show(text, 'success');
}
function applyPreset(id: (typeof PRESETS)[number]['id']) {
  if (ro.value) return;
  const preset = PRESETS.find((p) => p.id === id)!;
  const name = t(PRESET_TEXT[id][0]);
  // An RT preset keeps a key's Continuous RT setting (mode 2 stays 2).
  const n = perf.apply(ids.value, (p) => ({ ...preset.values, mode: preset.values.mode !== 0 && p.mode === 2 ? 2 : preset.values.mode }), name);
  presetApplied(name, n);
}
/** A saved preset: its values are already validated; perf.apply clamps them again to each key's own range and the model's precision. */
function applyUserPreset(p: UserPreset) {
  if (ro.value) return;
  const n = perf.apply(
    ids.value,
    (cur) => {
      const edit: Partial<PerfEdit> = {
        mode: p.mode === 0 ? 0 : p.continuous ? 1 : supportsIntervalRt(device.version) || cur.mode === 2 ? 2 : 1,
        normalPress: p.actuation,
        rtFirstTouch: p.actuation,
        pressDeadStroke: p.deadTop,
        releaseDeadStroke: p.deadBottom,
      };
      if (p.mode === 1) {
        edit.rtPress = p.rtPress;
        edit.rtRelease = p.rtRelease;
      }
      return edit;
    },
    p.name,
  );
  presetApplied(p.name, n);
}
const modeLabel = (m: 0 | 1) => (m === 0 ? t('perf.modeStandard') : t('perf.modeRt'));
const userPresetTitle = (p: UserPreset) => t('perf.presetUserTitle', { mode: modeLabel(p.mode), act: fmt(p.actuation) });
const userPresetMeta = (p: UserPreset) => t('perf.presetUserMeta', { mode: p.mode === 0 ? t('perf.modeStandard') : 'RT', act: formatMm(p.actuation, decimals.value) });
/** The preset-delete toast: at most one. Deletes made while it is open merge into it; its Hoàn tác restores all of them. */
interface PresetToast { toastId: number; deleted: { p: UserPreset; index: number }[] }
let presetToast: PresetToast | null = null;
let ownPresetChange = false; // the toast's own deletes and restore are not "another change" to the saved list
function dismissPresetToast() {
  if (presetToast) toast.dismiss(presetToast.toastId);
  presetToast = null;
}
// Any other change of the saved list (a new save) makes the pending restore stale: close the toast and drop it.
const stopPresetWatch = watch(() => userPresets.presets, () => {
  if (!ownPresetChange) dismissPresetToast();
}, { flush: 'sync' });
onBeforeUnmount(stopPresetWatch);
/** Deleting is immediate; the toast puts the presets back at their indexes. Presets are not in the history store, so this undo is local. */
function removeUserPreset(p: UserPreset) {
  const index = userPresets.presets.findIndex((x) => x.id === p.id);
  if (index < 0) return;
  ownPresetChange = true;
  userPresets.remove(p.id);
  ownPresetChange = false;
  const open = presetToast && toast.items.value.some((x) => x.id === presetToast!.toastId) ? presetToast : null;
  if (open) toast.dismiss(open.toastId); // merged: the new toast below replaces it and restarts the timer
  const state: PresetToast = { toastId: 0, deleted: [...(open?.deleted ?? []), { p, index }] };
  const n = state.deleted.length;
  const list = state.deleted.map((d) => d.p.name).join(', ');
  const text = n === 1 ? t('perf.presetDeleted', { name: p.name }) : t('perf.presetsDeleted', { n, names: list });
  const ariaLabel = n === 1 ? t('perf.presetUndoOne', { name: p.name }) : t('perf.presetUndoMany', { n });
  state.toastId = toast.show(text, 'info', undefined, { label: t('history.undo'), ariaLabel, run: () => restoreUserPresets(state) }, n === 1 ? undefined : list);
  presetToast = state;
}
/** Runs at most once (the state is consumed), and only while the list is still as the deletes left it. */
function restoreUserPresets(state: PresetToast) {
  if (presetToast !== state) return;
  presetToast = null;
  toast.dismiss(state.toastId);
  if (userPresets.presets.length + state.deleted.length > USER_PRESET_MAX) return;
  ownPresetChange = true;
  try {
    // Newest delete first, so each index is the one it had when its turn came. The store only appends (new ids): take the
    // presets after the index off and add them back behind the restored one.
    for (const { p, index } of [...state.deleted].reverse()) {
      const tail = userPresets.presets.slice(index);
      for (const x of tail) userPresets.remove(x.id);
      for (const { id: _id, name, ...values } of [p, ...tail]) userPresets.add(name, values);
    }
  } finally {
    ownPresetChange = false;
  }
}

// ----- "Lưu mẫu…": the scope's values, only when they agree
const saveValues = computed<Omit<UserPreset, 'id' | 'name'> | null>(() => {
  const m = mode.value;
  if (!recs.value.length || m === null) return null;
  const a = act.value.value;
  const top = deadTop.value.value;
  const bottom = deadBottom.value.value;
  if (a === null || top === null || bottom === null) return null;
  if (m === 1 && (rtPress.value.value === null || rtRelease.value.value === null || continuous.value === null)) return null;
  return {
    mode: m === 0 ? 0 : 1,
    continuous: continuous.value ?? true,
    actuation: a,
    rtPress: rtPress.value.value ?? rtPress.value.range[0],
    rtRelease: rtRelease.value.value ?? rtRelease.value.range[0],
    deadTop: top,
    deadBottom: bottom,
  };
});
const saveBlocked = computed<string | null>(() => {
  if (userPresets.presets.length >= USER_PRESET_MAX) return t('perf.presetFull', { n: USER_PRESET_MAX });
  if (!recs.value.length) return t('perf.presetNoKeys');
  return saveValues.value ? null : t('perf.presetMixed');
});
const saveOpen = ref(false);
const saveName = ref('');
function openSave() {
  if (saveBlocked.value) return;
  saveName.value = '';
  saveOpen.value = true;
}
function confirmSave() {
  const name = saveName.value.trim();
  if (!name || !saveValues.value) return;
  // Stored in this browser only: nothing goes to the keyboard.
  const saved = userPresets.add(name, saveValues.value);
  saveOpen.value = false;
  if (!saved) return;
  const full = userPresets.presets.length === USER_PRESET_MAX;
  toast.show(full ? t('perf.presetSavedFull', { name: saved.name, n: USER_PRESET_MAX }) : t('perf.presetSaved', { name: saved.name }), 'success');
  void showSaveResult(saved.id);
}
const saveFoot = ref<HTMLElement | null>(null);
/** After a save: focus (the Dialog restores it to the opener first; a disabled opener loses it) and scroll the card footer above the toast. */
async function showSaveResult(id: string) {
  await nextTick(); // the Dialog's own focus restore has run, and the save button reflects 6/6
  const footer = saveFoot.value;
  const btn = footer?.querySelector<HTMLButtonElement>('button');
  const target = btn && !btn.disabled ? btn : document.querySelector<HTMLElement>(`.preset[data-preset="${id}"]`);
  target?.focus({ preventScroll: true });
  await revealAboveToast(() => footer?.querySelector<HTMLElement>('#perf-save-why') ?? btn);
}

function tryNow() {
  const key = sel.focused !== null && sel.selected.has(sel.focused) ? sel.focused : loadedIds.value[0];
  void router.push({ query: { tab: 'test', key: String(key) } }); // the Key test tab of this page (DESIGN E §3.1)
}

</script>

<template>
  <div class="wb tab-frame">
      <!-- keyboard + scope bar -->
      <TabKeyboard :shows="shows" :shows-alt="showsAlt" :tip="scoped ? t('perf.scopeSelTip') : t('perf.scopeAllTip', { n: device.keys.length })">
        <KeyboardView
          :keys="device.keys"
          :legend="device.legend"
          :sublabel="sublabel"
          :badge="badge"
          :badge-title="badgeTitle"
          :badge-icon="badgeIcon"
          :fill="fill"
          :flag="uncalFlag"
          :loading="perf.loading"
          :style="{ '--metric': METRIC_TONE[view] }"
          selectable
        />
        <template #lead>
          <span class="scope" aria-live="polite">
            <strong class="num">{{ scoped ? t('perf.scopeSel', { n: loadedIds.length }) : t('perf.scopeAll', { n: device.keys.length }) }}</strong>
            <span v-if="scoped && scopeNames" class="scope__names sb__opt"> ({{ scopeNames }})</span>
            <span class="scope__hint sb__opt"> · {{ scoped ? t('perf.scopeSelHint') : t('perf.scopeAllHint') }}</span>
          </span>
        </template>
        <!-- the widest compact lead: what the bar keeps room for, whatever is selected -->
        <template #leadWidest>
          <span class="scope"><strong class="num">{{ t('perf.scopeAll', { n: device.keys.length }) }}</strong></span>
          <span class="scope"><strong class="num">{{ t('perf.scopeSel', { n: device.keys.length }) }}</strong></span>
        </template>
      </TabKeyboard>

      <div class="tab-scroll">
      <div class="ws-head" :class="{ 'ws-head--actuation': workspace === 'actuation' }">
        <h2 class="ws-head__title">{{ ft(workspace === 'rt' ? 'rapid' : 'actuation') }}</h2>
        <div class="ws-head__actions" role="group" :aria-label="t('perf.scopeSelTip')">
          <Button variant="secondary" :disabled="!device.keys.length" @click="sel.all()">{{ t('ws.selectAll') }}</Button>
          <Button variant="secondary" :disabled="!scoped" @click="sel.clear()">{{ t('ws.discard') }}</Button>
        </div>
      </div>

      <p v-if="ro && !isGeneric" class="ro-note" role="note">
        <IconLock :size="16" stroke-width="1.75" aria-hidden="true" /><span>{{ t('perf.readOnly') }}</span>
      </p>

      <div v-if="perf.deepKeys.length && !perf.loadError" class="deep-note" role="status">
        <IconInfoCircle :size="16" stroke-width="1.75" aria-hidden="true" />
        <span class="deep-note__text">{{ t('perf.deepNote', { n: perf.deepKeys.length, keys: deepKeyNames }) }}</span>
        <Button variant="secondary" size="sm" :disabled="ro" @click="fixDeep">{{ t('perf.deepFix') }}</Button>
      </div>

      <!-- load error -->
      <Card v-if="perf.loadError" :title="t('perf.loadFailed')" :subtitle="perf.loadError">
        <div><Button :icon="IconRefresh" @click="perf.load(true)">{{ t('perf.reload') }}</Button></div>
      </Card>

      <!-- loading skeleton -->
      <div v-else-if="perf.loading" class="grid ws loading-grid" aria-busy="true">
        <p class="loading num">{{ t('perf.loading', { n: perf.loadedCount, total: device.keys.length }) }}</p>
        <div v-for="i in 3" :key="i" class="skel-card">
          <div class="skeleton" style="width: 40%; height: 14px" />
          <div class="skeleton" style="height: 120px" />
          <div class="skeleton" style="width: 70%; height: 12px" />
        </div>
      </div>

      <!-- editors: row 1 is the column grid (its height is held); saved presets sit in their own row below -->
      <div v-else-if="hasKeys" class="editors">
        <p v-if="isGeneric && device.unknown.rtPrecision" class="fst__desc" data-testid="travel-precision-unknown">
          {{ t('settings.rtPrecision') }}: {{ t('mkb.common.unknown') }}
        </p>
        <div ref="keptEl" class="kept" :class="{ 'kept--empty': !perf.keptNotices.length }">
          <p class="kept__text num" role="status">{{ perf.keptNotices.map(keptText).join(' · ') }}</p>
          <IconButton v-if="perf.keptNotices.length" :icon="IconX" size="sm" :label="t('perf.keptHide')" @click="perf.clearKeptNotices()" />
        </div>
      <div
        ref="gridEl"
        class="grid ws"
        :class="[workspace === 'rt' ? 'ws--rapid' : 'ws--actuation', { 'grid--note': unknownCount }]"
        :style="{ minHeight: gridMinH ? gridMinH + 'px' : undefined }"
      >
        <div v-if="unknownCount" class="unknown" role="note">
          <IconAlertTriangle :size="16" stroke-width="1.5" aria-hidden="true" />
          <span>{{ t('perf.unknownModes', { n: unknownCount }) }}</span>
        </div>

        <template v-if="recs.length && workspace === 'actuation'">
          <Card class="c-act" :title="t('ws.setActPoint')" :subtitle="t('ws.actDesc')">
            <p class="ws-scope num">{{ t('ws.changeFor', { n: ids.length }) }}</p>
            <div class="act" :class="{ 'act--mixed': act.value === null }">
              <TravelEditor
                :value="act.value"
                :range="act.range"
                :min="minMm"
                :max="maxTravel"
                :step="stepMm"
                :decimals="decimals"
                :dead-top="deadTop.value"
                :dead-bottom="deadBottom.value"
                :label="t('perf.actuation')"
                :describedby="lowAct ? lowActId : undefined"
                :disabled="ro"
                @update="setActuation"
                @step="stepActuation"
                @commit="endGesture"
              />
              <div class="act__readout">
                <span class="micro">{{ t('perf.travel') }}</span>
                <div class="big">
                  <AnimatedNumber v-if="act.value !== null" :value="act.value" :decimals="decimalsFor(act.value, decimals)" />
                  <span v-else class="mixed">{{ fmtEdit(act.range[0]) }}–{{ fmtEdit(act.range[1]) }}</span>
                  <span class="unit">mm</span>
                </div>
                <NumberField
                  :model-value="act.value"
                  :min="minMm"
                  :max="maxTravel"
                  :step="stepMm"
                  :fine-step="stepMm"
                  :decimals="decimals"
                  :label="t('perf.actuation')"
                  :describedby="lowAct ? lowActId : undefined"
                  :disabled="ro"
                  relative
                  @update:model-value="setActuation($event, false)"
                  @step="stepActuation"
                />
                <span class="hint num">{{ t('perf.range', { max: fmt(maxTravel) }) }}</span>
              </div>
            </div>
            <div class="low-wrap" role="status">
              <p v-if="lowAct" :id="lowActId" class="low-note">{{ t('perf.lowAct') }}</p>
            </div>
          </Card>

          <Card class="c-feedback" :title="t('ws.visualFeedback')" :subtitle="t('ws.visualFeedbackDesc')">
            <p class="hint">{{ t('ws.feedbackIdle') }}</p>
            <Button variant="secondary" :icon="IconFlask" :disabled="!hasKeys" :title="t('perf.tryNowHint')" @click="tryNow">
              {{ t('ws.openKeyTest') }}
            </Button>
          </Card>

          <StdCycleCard
            v-if="stdShown"
            class="c-std std"
            :actuation="act.range"
            :release="stdRelease.range"
            :max-travel="maxTravel"
            :fmt="fmt"
          />
          <!-- Secondary controls: the same existing editors, below the reference's two primary panels. -->
          <div class="ws-sub">
            <Card class="c-mode" :title="t('perf.mode')">
              <Segmented :model-value="mode" :options="modeOptions" :label="t('perf.mode')" :disabled="ro" @update:model-value="setMode" />
              <p class="hint">{{ mode === null ? t('perf.modeMixed') : mode === 1 ? t('perf.modeHintRt') : t('perf.modeHintStandard') }}</p>
              <div v-if="anyRt && intervalRt" class="continuous">
                <Switch
                  :model-value="continuous ?? false"
                  :label="continuous === null ? `${t('perf.continuous')} (${t('perf.mixed')})` : t('perf.continuous')"
                  :disabled="ro"
                  @update:model-value="setContinuous"
                />
                <p class="hint">{{ continuous === false ? t('perf.continuousOffHint') : t('perf.continuousOnHint') }}</p>
              </div>
            </Card>

            <Card v-if="anyRt" class="c-rt" :title="t('perf.rt')">
              <template #actions>
                <button
                  type="button"
                  class="link"
                  :class="{ 'link--on': rtLinked }"
                  :aria-pressed="rtLinked"
                  :title="t('perf.rtLinkHint')"
                  :disabled="ro"
                  @click="rtLinkOverride = !rtLinked"
                >
                  <component :is="rtLinked ? IconLink : IconLinkOff" :size="16" stroke-width="1.5" aria-hidden="true" />
                  {{ t('perf.rtLinkLabel') }}
                </button>
              </template>
              <div class="field">
                <div class="field__row">
                  <span class="field__label">{{ t('perf.rtPress') }}</span>
                  <NumberField
                    :model-value="rtPress.value"
                    :min="minMm"
                    :max="LIMITS.rtMax"
                    :step="stepMm"
                    :fine-step="stepMm"
                    :decimals="decimals"
                    :label="t('perf.rtPress')"
                    :describedby="lowRt ? lowRtId : undefined"
                    :disabled="ro"
                    relative
                    @update:model-value="setRt('rtPress', $event, false)"
                    @step="stepRt('rtPress', $event)"
                  />
                </div>
                <Slider
                  :model-value="rtPress.value ?? rtPress.range[0]"
                  :range="rtPress.value === null ? rtPress.range : null"
                  :min="minMm"
                  :max="LIMITS.rtMax"
                  :step="stepMm"
                  :fine-step="stepMm"
                  :page-step="0.1"
                  :format="sliderText"
                  :label="t('perf.rtPress')"
                  :describedby="lowRt ? lowRtId : undefined"
                  style="--sl-tone: var(--m-press)"
                  :disabled="ro"
                  relative
                  @step="stepRt('rtPress', $event)"
                  @update:model-value="setRt('rtPress', $event)"
                  @commit="endGesture"
                />
              </div>
              <div class="field">
                <div class="field__row">
                  <span class="field__label">{{ t('perf.rtRelease') }}</span>
                  <NumberField
                    :model-value="rtRelease.value"
                    :min="minMm"
                    :max="LIMITS.rtMax"
                    :step="stepMm"
                    :fine-step="stepMm"
                    :decimals="decimals"
                    :label="t('perf.rtRelease')"
                    :describedby="lowRt ? lowRtId : undefined"
                    :disabled="ro"
                    relative
                    @update:model-value="setRt('rtRelease', $event, false)"
                    @step="stepRt('rtRelease', $event)"
                  />
                </div>
                <Slider
                  :model-value="rtRelease.value ?? rtRelease.range[0]"
                  :range="rtRelease.value === null ? rtRelease.range : null"
                  :min="minMm"
                  :max="LIMITS.rtMax"
                  :step="stepMm"
                  :fine-step="stepMm"
                  :page-step="0.1"
                  :format="sliderText"
                  :label="t('perf.rtRelease')"
                  :describedby="lowRt ? lowRtId : undefined"
                  style="--sl-tone: var(--m-release)"
                  :disabled="ro"
                  relative
                  @step="stepRt('rtRelease', $event)"
                  @update:model-value="setRt('rtRelease', $event)"
                  @commit="endGesture"
                />
              </div>
              <div class="low-wrap" role="status">
                <p v-if="lowRt" :id="lowRtId" class="low-note">{{ t('perf.lowRt') }}</p>
              </div>
            </Card>

            <Card class="c-dead" :title="t('perf.deadzones')" :subtitle="t('perf.deadHint')">
              <div v-for="dz in deadFields" :key="dz.field" class="field">
                <div class="field__row">
                  <span class="field__label">{{ dz.label }}</span>
                  <NumberField
                    :model-value="dz.s.value"
                    :min="0"
                    :max="LIMITS.deadMax"
                    :step="stepMm"
                    :fine-step="stepMm"
                    :decimals="decimals"
                    :label="dz.label"
                    :disabled="ro"
                    relative
                    @update:model-value="setDead(dz.field, $event, false)"
                    @step="stepDead(dz.field, $event)"
                  />
                </div>
                <Slider
                  :model-value="dz.s.value ?? dz.s.range[0]"
                  :range="dz.s.value === null ? dz.s.range : null"
                  :min="0"
                  :max="LIMITS.deadMax"
                  :step="stepMm"
                  :fine-step="stepMm"
                  :page-step="0.1"
                  :format="sliderText"
                  :label="dz.label"
                  style="--sl-tone: var(--m-deadzone)"
                  :disabled="ro"
                  relative
                  @step="stepDead(dz.field, $event)"
                  @update:model-value="setDead(dz.field, $event)"
                  @commit="endGesture"
                />
              </div>
            </Card>
          </div>
        </template>

        <template v-if="recs.length && workspace === 'rt'">
          <Card class="c-mode" :title="t('ws.rtEnable')">
            <div class="ws-toggle-row">
              <p class="hint">{{ modeMixed ? t('perf.modeMixed') : t('ws.rtEnabledOn', { n: rtRecs.length }) }}</p>
              <Switch :model-value="modeOn" :label="t('ws.rtEnable')" :disabled="ro" @update:model-value="setMode($event ? 1 : 0)" />
            </div>
            <p class="hint">{{ t('ws.rtDesc') }}</p>
          </Card>

          <Card class="c-rt" :title="t('ws.rtSensitivity')" :subtitle="t('ws.rtSensDesc')">
            <template #actions>
              <button
                type="button"
                class="link"
                :class="{ 'link--on': rtLinked }"
                :aria-pressed="rtLinked"
                :title="t('perf.rtLinkHint')"
                :disabled="ro"
                @click="rtLinkOverride = !rtLinked"
              >
                <component :is="rtLinked ? IconLink : IconLinkOff" :size="16" stroke-width="1.5" aria-hidden="true" />
                {{ t('perf.rtLinkLabel') }}
              </button>
            </template>
            <div class="field">
              <div class="field__row">
                <span class="field__label">{{ t('perf.rtPress') }}</span>
                <NumberField
                  :model-value="rtPress.value"
                  :min="minMm"
                  :max="LIMITS.rtMax"
                  :step="stepMm"
                  :fine-step="stepMm"
                  :decimals="decimals"
                  :label="t('perf.rtPress')"
                  :describedby="lowRt ? lowRtId : undefined"
                  :disabled="ro"
                  relative
                  @update:model-value="setRt('rtPress', $event, false)"
                  @step="stepRt('rtPress', $event)"
                />
              </div>
              <Slider
                :model-value="rtPress.value ?? rtPress.range[0]"
                :range="rtPress.value === null ? rtPress.range : null"
                :min="minMm"
                :max="LIMITS.rtMax"
                :step="stepMm"
                :fine-step="stepMm"
                :page-step="0.1"
                :format="sliderText"
                :label="t('perf.rtPress')"
                :describedby="lowRt ? lowRtId : undefined"
                style="--sl-tone: var(--m-press)"
                :disabled="ro"
                relative
                @step="stepRt('rtPress', $event)"
                @update:model-value="setRt('rtPress', $event)"
                @commit="endGesture"
              />
            </div>
            <div class="field">
              <div class="field__row">
                <span class="field__label">{{ t('perf.rtRelease') }}</span>
                <NumberField
                  :model-value="rtRelease.value"
                  :min="minMm"
                  :max="LIMITS.rtMax"
                  :step="stepMm"
                  :fine-step="stepMm"
                  :decimals="decimals"
                  :label="t('perf.rtRelease')"
                  :describedby="lowRt ? lowRtId : undefined"
                  :disabled="ro"
                  relative
                  @update:model-value="setRt('rtRelease', $event, false)"
                  @step="stepRt('rtRelease', $event)"
                />
              </div>
              <Slider
                :model-value="rtRelease.value ?? rtRelease.range[0]"
                :range="rtRelease.value === null ? rtRelease.range : null"
                :min="minMm"
                :max="LIMITS.rtMax"
                :step="stepMm"
                :fine-step="stepMm"
                :page-step="0.1"
                :format="sliderText"
                :label="t('perf.rtRelease')"
                :describedby="lowRt ? lowRtId : undefined"
                style="--sl-tone: var(--m-release)"
                :disabled="ro"
                relative
                @step="stepRt('rtRelease', $event)"
                @update:model-value="setRt('rtRelease', $event)"
                @commit="endGesture"
              />
            </div>
            <div class="low-wrap" role="status">
              <p v-if="lowRt" :id="lowRtId" class="low-note">{{ t('perf.lowRt') }}</p>
            </div>
          </Card>

          <Card v-if="intervalRt" class="c-cont" :title="t('ws.continuous')" :subtitle="t('ws.continuousDesc')">
            <div class="ws-toggle-row">
              <p class="hint">{{ continuous === false ? t('ws.continuousOff') : t('ws.continuousOn') }}</p>
              <Switch
                :model-value="continuous ?? false"
                :label="continuous === null ? `${t('ws.continuous')} (${t('perf.mixed')})` : t('ws.continuous')"
                :disabled="ro"
                @update:model-value="setContinuous"
              />
            </div>
          </Card>
        </template>

        <Card v-if="recs.length" class="c-presets presets" :title="t('ws.presets')">
          <div class="presets">
            <button v-for="p in PRESETS" :key="p.id" type="button" class="preset" :disabled="ro" @click="applyPreset(p.id)">
              <span class="preset__name">{{ t(PRESET_TEXT[p.id][0]) }}</span>
              <span class="preset__desc num">{{ t(PRESET_TEXT[p.id][1]) }}</span>
            </button>
          </div>
        </Card>
      </div>


      <div class="saved" :class="{ 'saved--actuation': workspace === 'actuation' }">
        <Card class="saved__card" :title="t('perf.presetsOwn')" :subtitle="t('perf.presetsOwnSub', { n: userPresets.presets.length, max: USER_PRESET_MAX })">
          <div class="presets">
            <p v-if="!userPresets.presets.length" class="hint">{{ t('perf.presetsEmpty') }}</p>
            <div v-for="u in userPresets.presets" :key="u.id" class="preset-row">
              <button type="button" class="preset" :data-preset="u.id" :title="userPresetTitle(u)" :disabled="ro" @click="applyUserPreset(u)">
                <span class="preset__name">{{ u.name }}</span>
                <span class="preset__desc num">{{ userPresetMeta(u) }}</span>
              </button>
              <button type="button" class="preset-x" :aria-label="t('perf.presetDelete', { name: u.name })" :title="t('perf.presetDelete', { name: u.name })" :disabled="isGeneric" @click="removeUserPreset(u)">
                <IconX :size="14" stroke-width="2" aria-hidden="true" />
              </button>
            </div>
          </div>
          <div ref="saveFoot" class="presets__save">
            <Button variant="secondary" size="sm" :disabled="isGeneric || !!saveBlocked" :aria-describedby="saveBlocked ? 'perf-save-why' : undefined" @click="openSave">
              {{ t('perf.presetSaveCurrent') }}
            </Button>
            <p v-if="saveBlocked" id="perf-save-why" class="hint">{{ saveBlocked }}</p>
          </div>
        </Card>
      </div>
      <details ref="viewTools" class="view-tools">
        <summary>{{ t('ws.keyboardShows') }}</summary>
      <div class="ws-tools">
        <span class="ws-tools__label">{{ t('ws.keyboardShows') }}</span>
        <div class="chips" role="radiogroup" :aria-label="t('perf.metric')" @keydown="onRadioGroupKey">
          <button
            v-for="(m, i) in METRICS"
            :key="m.id"
            type="button"
            role="radio"
            class="chip"
            :style="{ '--chip': METRIC_TONE[m.id] }"
            :aria-checked="view === m.id"
            :tabindex="radioTabindex(view === m.id, i, true)"
            @click="view = m.id"
          >
            <span class="chip__dot" :class="{ 'chip__dot--rt': m.id === 'rt' }" aria-hidden="true" />{{ t(m.label) }}
          </button>
        </div>
        <InfoTip :text="metricTip" />
        <div class="wb__group ws-tools__right">
          <span v-if="!isGeneric && decimals === 3" ref="fstEl" class="fst">
            <Switch v-model="fineStep" :label="t('perf.fineStep')" :describedby="fineStepDescId" />
            <span :id="fineStepDescId" class="fst__desc num">{{ fineStep ? t('perf.fineStepOn') : t('perf.fineStepOff') }}</span>
            <InfoTip :text="t('perf.fineStepTip')" />
          </span>
          <Switch v-model="depthShading" :label="t('perf.depthShading')" :disabled="view !== 'actuation'" />
          <InfoTip :text="t('perf.depthShadingHint')" />
        </div>
      </div>
      </details>
      </div>
    <Dialog v-model:open="saveOpen" :title="t('perf.presetSaveTitle')" :width="400">
      <form class="save" @submit.prevent="confirmSave">
        <label class="save__label">
          {{ t('perf.presetName') }}
          <input v-model="saveName" class="save__input" :maxlength="USER_PRESET_NAME_MAX" autocomplete="off" spellcheck="false">
        </label>
        <p class="hint">{{ t('perf.presetNote') }}</p>
      </form>
      <template #footer>
        <Button variant="ghost" @click="saveOpen = false">{{ t('perf.presetCancel') }}</Button>
        <Button variant="primary" :disabled="!saveName.trim()" @click="confirmSave">{{ t('perf.presetSaveBtn') }}</Button>
      </template>
    </Dialog>
      </div>
  </div>
</template>

<style scoped>
.wb { display: flex; flex-direction: column; gap: var(--s-4); container-type: inline-size; }
/* The complete keyboard leads the workspace; display preferences stay below the editor. */
.wb__bar { display: flex; flex-direction: column; align-items: stretch; gap: var(--s-3); }
.ws-head { display: flex; align-items: flex-end; justify-content: space-between; flex-wrap: wrap; gap: var(--s-2) var(--s-4); }
.ws-head--actuation { width: 100%; max-width: 1040px; margin-inline: auto; }
.ws-head__titles { flex: 1 1 320px; min-width: 0; }
.ws-head__title { margin: 0; font-size: var(--fs-hero); font-weight: 700; line-height: 1.2; color: var(--fg-1); }
.ws-head__sub { margin: 2px 0 0; font-size: var(--fs-label); color: var(--fg-3); }
.ws-head__actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: var(--s-2); }
.view-tools { border: 1px solid var(--line-1); border-radius: var(--r-control); padding: var(--s-3); }
.view-tools summary { cursor: pointer; color: var(--fg-2); font-size: var(--fs-label); }
.view-tools[open] .ws-tools { margin-top: var(--s-3); }
.ws-tools { display: flex; align-items: center; flex-wrap: wrap; gap: var(--s-2) var(--s-3); }
.ws-tools__label { font-size: var(--fs-label); color: var(--fg-3); }
.ws-tools__right { margin-left: auto; flex-wrap: wrap; justify-content: flex-end; }

.ws-tools__fine { display: inline-flex; }
.wb__group { display: flex; flex: none; align-items: center; gap: var(--s-1); }
.wb__try { flex: none; }
.chips { display: flex; gap: 4px; }
.chip {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 9px;
  border-radius: var(--r-control);
  border: 1px solid var(--line-1);
  background: var(--bg-2);
  color: var(--fg-2);
  font-size: var(--fs-label);
  font-weight: 500;
  white-space: nowrap;
  transition: background var(--t-fast) var(--ease), color var(--t-fast) var(--ease), border-color var(--t-fast) var(--ease);
}
.chip:hover:not(:disabled) { color: var(--fg-1); border-color: var(--line-3); }
.chip__dot { width: 8px; height: 8px; border-radius: 50%; background: var(--chip); flex: none; }
.chip__dot--rt { background: linear-gradient(90deg, var(--m-press) 50%, var(--m-release) 50%); }
.chip[aria-checked='true'] { background: var(--sel-bg); border-color: var(--acc-line); color: var(--fg-1); }
/* The RT tag on a keycap (actuation view). */
.kb :deep(.cap__badge) { font-size: var(--fs-caption); font-weight: 600; opacity: 1; }

.scope { flex: 1; min-width: 0; font-size: var(--fs-label); color: var(--acc); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.scope strong { font-weight: 600; }
.scope__names { color: var(--fg-2); }
.scope__hint { color: var(--fg-3); }

.grid { display: grid; gap: var(--panel-gap); align-items: start; }
/* G2 compositions: Actuation Point is the reference's centred 760 px two-panel column; Rapid Trigger is three panels. */
.ws--actuation { width: 100%; max-width: 1040px; margin: 0 auto; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); }
.ws--actuation > .c-presets { grid-column: 1 / -1; }
.ws--rapid { width: 100%; grid-template-columns: repeat(3, minmax(0, 1fr)); }
.ws--rapid > .c-presets { grid-column: 1 / -1; }
.ws > .card { min-height: 340px; }
.ws > .c-presets, .ws > .c-std { min-height: 0; }
.ws-sub { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--panel-gap); align-items: start; }
.ws-sub > .card { min-height: 0; }
.ws-toggle-row { display: flex; align-items: center; justify-content: space-between; gap: var(--s-3); margin-bottom: var(--s-2); }
.ws-toggle-row .hint { margin: 0; }
.ws-toggle-row .hint:first-child { font-size: var(--fs-caption); font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; }
.c-mode :deep(.sw__label), .c-cont :deep(.sw__label) { display: none; }
.c-act { gap: var(--s-3); }
.ws-scope { margin: 0; font-size: var(--fs-label); font-weight: 700; letter-spacing: 0.02em; text-transform: uppercase; color: var(--acc); }
@container (max-width: 900px) { .ws-sub { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@container (max-width: 820px) { .ws--actuation { grid-template-columns: 1fr; } }
@container (max-width: 760px) { .ws--rapid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@container (max-width: 560px) { .grid { grid-template-columns: 1fr; } .ws-sub { grid-template-columns: 1fr; } }
.loading-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
/* A note above the columns takes its own row; the columns' row takes all the spare height (the min-height hold). */
.grid--note { grid-template-rows: auto 1fr; }
/* Saved presets: a second row with the same columns, so nothing in it can stretch row 1. */
.editors { display: flex; flex-direction: column; gap: var(--s-4); }
.fst { display: flex; flex-wrap: wrap; align-items: center; column-gap: var(--s-3); row-gap: var(--s-1); }
.fst__desc { font-size: var(--fs-label); color: var(--fg-2); }
.kept { display: flex; align-items: center; gap: var(--s-2); font-size: var(--fs-label); color: var(--fg-2); }
.kept--empty { margin-top: calc(-1 * var(--s-4)); }
.kept__text { flex: 1 1 auto; min-width: 0; margin: 0; }
.saved { width: 100%; margin-top: var(--s-4); }
.saved--actuation { max-width: 1040px; margin-right: auto; margin-left: auto; }

.loading { grid-column: 1 / -1; margin: 0; color: var(--fg-3); }
.skel-card {
  display: flex;
  flex-direction: column;
  gap: var(--s-3);
  padding: var(--s-5);
  background: var(--panel);
  border: 1px solid var(--line-1);
  border-radius: var(--r-card);
}

/* In the Actuation grower the editor and readout are centred in the spare height. */
.act { display: grid; grid-template-columns: minmax(0, 1fr) 150px; gap: var(--s-2); align-items: center; }
.act :deep(.te) { height: 186px; gap: var(--s-1); justify-self: center; }
.act :deep(.te__switch) { width: 104px; height: 186px; }
.act :deep(.te__scale) { gap: 2px; }
.act :deep(.te__ruler) { width: 30px; }
@container (max-width: 560px) {
  .act { grid-template-columns: minmax(0, 1fr) 150px; }
}
.act--mixed .act__readout { grid-column: 1 / -1; grid-row: 1; }
.act--mixed :deep(.te) { grid-column: 1 / -1; grid-row: 2; }
.act--mixed .big { flex-wrap: nowrap; }
.act__readout { display: flex; flex-direction: column; gap: var(--s-2); min-width: 0; }
.big { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px; font-size: 40px; font-weight: 600; letter-spacing: -0.02em; line-height: 1.05; }
.big .unit { font-size: var(--fs-card); font-weight: 500; color: var(--fg-3); letter-spacing: 0; }
.big .mixed { font-size: var(--fs-hero); color: var(--fg-2); }
.act__readout :deep(.nf) { width: 150px; }

.link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px;
  border: 1px solid var(--line-1);
  border-radius: var(--r-control);
  background: transparent;
  color: var(--fg-2);
  font-size: var(--fs-label);
  transition: background var(--t-fast) var(--ease), color var(--t-fast) var(--ease), border-color var(--t-fast) var(--ease);
}
.link:hover:not(:disabled) { background: var(--bg-3); color: var(--fg-1); }
.link:disabled { opacity: 0.35; cursor: not-allowed; }
.link--on { color: var(--acc); background: var(--acc-soft); border-color: var(--acc-line); }
.ro-note {
  display: flex; align-items: flex-start; gap: var(--s-2); margin: 0; padding: var(--s-3) var(--s-4);
  border-radius: var(--r-control); background: color-mix(in srgb, var(--warn) 14%, transparent);
  color: var(--fg-1); font-size: var(--fs-label); line-height: 18px;
}
.ro-note svg { flex: none; margin-top: 1px; color: var(--warn); }
.deep-note {
  display: flex; align-items: center; flex-wrap: wrap; gap: var(--s-2) var(--s-3);
  padding: var(--s-3) var(--s-4);
  border: 1px solid var(--line-2); border-radius: var(--r-control);
  background: var(--panel); color: var(--fg-1);
  font-size: var(--fs-label); line-height: 1.45;
}
.deep-note > svg { flex: none; color: var(--info); }
.deep-note__text { flex: 1 1 260px; min-width: 0; }
.deep-note > :deep(.btn) { flex: none; margin-left: auto; }
.unknown {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  gap: var(--s-2);
  padding: var(--s-3) var(--s-4);
  border: 1px solid var(--line-2);
  border-radius: var(--r-control);
  background: var(--panel);
  color: var(--fg-2);
  font-size: var(--fs-label);
}
.hint { color: var(--fg-3); font-size: var(--fs-label); }
.low-wrap:empty { margin-top: calc(-1 * var(--s-4)); }
.low-note { margin: 0; font-size: var(--fs-label); color: var(--fg-2); }
/* Pinned to the bottom of the Mode card: the spare height opens above it, between the hint and the switch. */
.continuous { display: grid; gap: var(--s-2); margin-top: auto; padding-top: var(--s-4); border-top: 1px solid var(--line-1); }
/* In a grower the fields share the spare height, each centred in its share. */
.field { display: flex; flex: 1 1 auto; flex-direction: column; justify-content: center; gap: var(--s-2); }
.field__row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--s-1) var(--s-3); }
.field__label { color: var(--fg-2); }
.field__row :deep(.nf) { width: 132px; }

.presets { display: flex; flex: 1 1 auto; flex-direction: column; gap: var(--s-2); }
.preset {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  flex: 1 1 auto;
  gap: 2px;
  padding: 10px 12px;
  border-radius: var(--r-control);
  border: 1px solid var(--line-1);
  background: var(--bg-3);
  text-align: left;
  transition: background var(--t-fast) var(--ease), border-color var(--t-fast) var(--ease), transform var(--t-fast) var(--ease);
}
.preset:hover:not(:disabled) { background: var(--bg-4); border-color: var(--acc-line); }
.preset:disabled { opacity: 0.45; cursor: not-allowed; }
.preset:active { transform: translateY(1px); }
.preset__name { font-weight: 600; }
.preset__desc { font-size: var(--fs-label); color: var(--fg-3); }
.preset:hover:not(:disabled) .preset__desc { color: var(--fg-2); }
/* Saved presets: the same rows as the built-ins, with a × beside each. */
.preset-row { position: relative; display: flex; flex: 1 1 auto; }
.preset-row .preset { flex: 1; min-width: 0; padding-right: 40px; }
.preset__name { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.preset-x { position: absolute; top: 50%; right: 8px; transform: translateY(-50%); display: grid; place-items: center; width: 24px; height: 24px; border: 0; background: transparent; border-radius: var(--r-control); color: var(--fg-3); }
.preset-x:hover { color: var(--danger); background: var(--bg-4); }
.presets__save { display: flex; flex-direction: column; align-items: flex-start; gap: var(--s-1); }
.presets__save .hint { margin: 0; font-size: var(--fs-caption); }

.save { display: grid; gap: var(--s-3); }
.save__label { display: grid; gap: var(--s-2); color: var(--fg-2); }
.save__input { height: 34px; padding: 0 10px; border: 1px solid var(--line-2); border-radius: var(--r-control); background: var(--bg-1); color: var(--fg-1); }

@media (max-width: 899px) {
  .shell--generic .wb__bar { white-space: normal; max-width: 100%; }
  .shell--generic .wb__group { flex: 0 1 auto; flex-wrap: wrap; min-width: 0; max-width: 100%; }
  .shell--generic .chips { flex-wrap: wrap; max-width: 100%; }
  .shell--generic .editors,
  .shell--generic .grid,
  .shell--generic .pcol,
  .shell--generic .saved { min-width: 0; max-width: 100%; }
  .shell--generic .continuous { grid-template-columns: minmax(0, 1fr); min-width: 0; }
  .shell--generic .continuous :deep(.sw),
  .shell--generic .continuous :deep(.sw__label) { white-space: normal; max-width: 100%; }
  .shell--generic .field__row { flex-wrap: wrap; }
}
</style>
