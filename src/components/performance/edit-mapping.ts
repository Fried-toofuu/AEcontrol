import type { Performance as PerformanceRec } from '../../protocol';
import { isRtMode } from '../../protocol';
import { actuationOf } from '../../stores/performance';
import type { PerfEdit } from '../../stores/performance';

type Sensitivity = 'rtPress' | 'rtRelease';
type Deadzone = 'pressDeadStroke' | 'releaseDeadStroke';
const add = (value: number, delta: number) => Number((value + delta).toFixed(3));

/** Derive the initial view preference from device values, without changing them. */
export function deriveRtLinked(recs: PerformanceRec[], isRt = isRtMode): boolean {
  return recs.filter((p) => isRt(p.mode)).every((p) => Math.abs(p.rtPress - p.rtRelease) < 0.0005);
}

export function actuationPatch(value: number): Partial<PerfEdit> {
  return { normalPress: value, rtFirstTouch: value };
}

export function stepActuationPatch(record: PerformanceRec, delta: number): Partial<PerfEdit> {
  return actuationPatch(add(actuationOf(record), delta));
}

/** A mode-family switch carries the displayed actuation into both stored fields. */
export function modeRtPatch(record: PerformanceRec, on: boolean): Partial<PerfEdit> {
  const mode = on ? isRtMode(record.mode) ? record.mode : 1 : 0;
  return isRtMode(mode) === isRtMode(record.mode) ? { mode } : { mode, ...actuationPatch(actuationOf(record)) };
}

export function continuousPatch(on: boolean): Partial<PerfEdit> {
  return { mode: on ? 1 : 2 };
}

export function sensitivityPatch(which: Sensitivity, value: number, linked: boolean): Partial<PerfEdit> {
  return linked ? { rtPress: value, rtRelease: value } : { [which]: value };
}

export function stepSensitivityPatch(record: PerformanceRec, which: Sensitivity, delta: number, linked: boolean): Partial<PerfEdit> {
  return sensitivityPatch(which, add(record[which], delta), linked);
}

export function deadzonePatch(which: Deadzone, value: number): Partial<PerfEdit> {
  return { [which]: value };
}

export function stepDeadzonePatch(record: PerformanceRec, which: Deadzone, delta: number): Partial<PerfEdit> {
  return deadzonePatch(which, add(record[which], delta));
}
