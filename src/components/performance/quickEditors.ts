// Quick Settings editors (G2-A): the same per-key scope, mixed-value and edit semantics as the Travel workspace, composed
// for the Quick page. It uses the existing performance store actions only (perf.apply -> history + 350 ms sync) and adds
// no store, poller, subscription or transport path of its own.
import { computed, ref, watch } from 'vue';
import { useDeviceStore } from '../../stores/device';
import { useSelectionStore } from '../../stores/selection';
import { usePerformanceStore, actuationOf, isKnownMode, perfMinMm, rangeMm } from '../../stores/performance';
import type { PerfEdit } from '../../stores/performance';
import type { Performance as PerformanceRec, PerfMode, PhysicalKey } from '../../protocol';
import { isRtMode, supportsIntervalRt } from '../../protocol';
import { releasePoint, settingsFrom } from '../../stores/live';
import { useHistoryStore } from '../../stores/history';
import { useToast } from '../ui/toast';
import { t } from '../../i18n/vi';
import { capDecimals } from '../../data/keycapActuation';
import { actuationPatch, continuousPatch, deadzonePatch, deriveRtLinked, modeRtPatch, sensitivityPatch, stepActuationPatch, stepDeadzonePatch, stepSensitivityPatch } from './edit-mapping';

export const deriveRtLinkedQuick = deriveRtLinked;

const FINE_STEP_KEY = 'ae64.perf.fineStep';
function loadFineStep(): boolean {
  try {
    return localStorage.getItem(FINE_STEP_KEY) !== '0';
  } catch {
    return true;
  }
}

export interface EditorSummary { value: number | null; range: [number, number] }

export function useQuickEditors() {
  const device = useDeviceStore();
  const sel = useSelectionStore();
  const perf = usePerformanceStore();
  const history = useHistoryStore();
  const toast = useToast();
  /** A board outside the write allow-list (WHOLE P3): the panels read, they do not edit. */
  const ro = computed(() => !device.boardAllowed);

  const fineStep = ref(loadFineStep());
  const decimals = computed(() => capDecimals(device.rtPrecision));
  const minMm = computed(() => perfMinMm(device.rtPrecision));
  const stepMm = computed(() => (decimals.value === 3 && fineStep.value ? 0.001 : 0.01));

  /** The scope: the selection, or every key of the connected keyboard when nothing is selected (unchanged fallback). */
  const scoped = computed(() => sel.count > 0);
  const scopeIds = computed(() => scoped.value ? sel.ids : device.keys.map((k) => k.id));
  const loadedIds = computed(() => scopeIds.value.filter((id) => perf.values[id]));
  const unavailableCount = computed(() => scopeIds.value.length - loadedIds.value.length);
  const hasKeys = computed(() => loadedIds.value.length > 0);
  const ids = computed(() => loadedIds.value.filter((id) => isKnownMode(perf.values[id].mode)));
  const unknownCount = computed(() => loadedIds.value.length - ids.value.length);
  const recs = computed<PerformanceRec[]>(() => ids.value.map((id) => perf.values[id]));
  const scopeCount = computed(() => scopeIds.value.length);
  const allCount = computed(() => device.keys.length);

  function summary(get: (p: PerformanceRec) => number, list: PerformanceRec[] = recs.value): EditorSummary {
    const vs = list.map(get);
    if (!vs.length) return { value: null, range: [0, 0] };
    const lo = Math.min(...vs);
    const hi = Math.max(...vs);
    return { value: hi - lo < 0.0005 ? lo : null, range: [lo, hi] };
  }

  const maxTravel = computed(() => (recs.value.length ? Math.min(...recs.value.map(rangeMm)) : 3.31));
  const act = computed(() => summary(actuationOf));
  const stdRelease = computed(() => summary((p) => releasePoint(settingsFrom(p))));
  const rtRecs = computed(() => recs.value.filter((p) => isRtMode(p.mode)));
  const rtPress = computed(() => summary((p) => p.rtPress, rtRecs.value));
  const rtRelease = computed(() => summary((p) => p.rtRelease, rtRecs.value));
  const deadTop = computed(() => summary((p) => p.pressDeadStroke));
  const deadBottom = computed(() => summary((p) => p.releaseDeadStroke));
  const rtCount = computed(() => rtRecs.value.length);
  const stdCount = computed(() => recs.value.filter((p) => !isRtMode(p.mode)).length);

  const mode = computed<PerfMode | null>(() => {
    const m = new Set(recs.value.map((p): PerfMode => (isRtMode(p.mode) ? 1 : 0)));
    return m.size === 1 ? [...m][0] : null;
  });
  const anyRt = computed(() => recs.value.some((p) => isRtMode(p.mode)));
  const intervalRt = computed(() => supportsIntervalRt(device.version) || recs.value.some((p) => p.mode === 2));
  const continuous = computed<boolean | null>(() => {
    const m = new Set(recs.value.filter((p) => isRtMode(p.mode)).map((p) => p.mode));
    return m.size === 1 ? m.has(1) : null;
  });
  const rtLinked = computed(() => deriveRtLinkedQuick(rtRecs.value));

  /** Coalesced edit → one history entry (same keys/labels as the Travel workspace). */
  function edit(targets: number[], patch: (p: PerformanceRec) => Partial<PerfEdit>, what: string, coalesce?: string): number {
    if (ro.value) return 0;
    return perf.apply(targets, patch, what, coalesce);
  }

  function setModeRt(on: boolean): void {
    edit(ids.value, (p) => modeRtPatch(p, on), t('perf.mode'));
  }

  function setContinuous(on: boolean): void {
    edit(ids.value.filter((id) => isRtMode(perf.values[id].mode)), () => continuousPatch(on), t('perf.continuous'));
  }

  function setActuation(v: number, gesture = true): void {
    edit(ids.value, () => actuationPatch(v), t('perf.actuation'), gesture ? 'act' : 'nf-act');
  }
  function stepActuation(d: number): void {
    edit(ids.value, (p) => stepActuationPatch(p, d), t('perf.actuation'), 'step-act');
  }
  function setRt(which: 'rtPress' | 'rtRelease', v: number, linked: boolean, gesture = true): void {
    const patch = sensitivityPatch(which, v, linked);
    edit(ids.value.filter((id) => isRtMode(perf.values[id].mode)), () => patch, t('perf.rt'), gesture ? `rt-${which}` : `nf-rt-${which}`);
  }
  function stepRt(which: 'rtPress' | 'rtRelease', d: number, linked: boolean): void {
    edit(ids.value.filter((id) => isRtMode(perf.values[id].mode)), (p) => stepSensitivityPatch(p, which, d, linked), t('perf.rt'), `step-rt-${which}`);
  }
  function setDead(which: 'pressDeadStroke' | 'releaseDeadStroke', v: number, gesture = true): void {
    edit(ids.value, () => deadzonePatch(which, v), t('perf.deadzones'), gesture ? `dz-${which}` : `nf-dz-${which}`);
  }
  function stepDead(which: 'pressDeadStroke' | 'releaseDeadStroke', d: number): void {
    edit(ids.value, (p) => stepDeadzonePatch(p, which, d), t('perf.deadzones'), `step-dz-${which}`);
  }

  // ----- all-keys undo feedback: one toast, alive only while its entry is on top (the Travel workspace rule).
  let undoToast: { toastId: number; entry: number } | null = null;
  function dismissUndo(): void {
    if (undoToast) toast.dismiss(undoToast.toastId);
    undoToast = null;
  }
  watch(() => history.undoId, (id) => {
    if (undoToast && undoToast.entry !== id) dismissUndo();
  }, { flush: 'sync' });
  function announce(n: number): void {
    if (!n || scoped.value) return;
    const entry = history.undoId;
    if (entry === null) return;
    if (undoToast?.entry === entry && toast.items.value.some((x) => x.id === undoToast!.toastId)) return;
    dismissUndo();
    const run = () => { if (history.undoId === entry) history.undo(); };
    undoToast = { toastId: toast.show(t('perf.appliedAll', { n }), 'success', undefined, { label: t('history.undo'), run }), entry };
  }

  /** One user gesture: apply and announce all-keys edits. */
  function gesture(fn: () => void): void {
    const before = history.undoId;
    fn();
    if (history.undoId !== before && !scoped.value) announce(ids.value.length);
  }

  function pick(k: PhysicalKey, event?: MouseEvent): void {
    const mode: 'replace' | 'toggle' | 'range' = event && (event.ctrlKey || event.metaKey) ? 'toggle' : event?.shiftKey ? 'range' : 'replace';
    sel.select(k.id, mode);
  }

  return {
    device, sel, perf, ro, scoped, loadedIds, hasKeys, ids, recs, unknownCount, unavailableCount, scopeCount, allCount, recsLength: computed(() => recs.value.length),
    decimals, minMm, stepMm, fineStep, maxTravel, act, stdRelease, rtPress, rtRelease, deadTop, deadBottom, rtCount, stdCount,
    mode, anyRt, intervalRt, continuous, rtLinked, setModeRt, setContinuous,
    setActuation, stepActuation, setRt, stepRt, setDead, stepDead, announce, gesture, pick,
  };
}

export type QuickEditors = ReturnType<typeof useQuickEditors>;

/** Formatting helpers shared by the Quick panels. */
export const fmt4 = (v: number, decimals: number): string => v.toFixed(decimals);
