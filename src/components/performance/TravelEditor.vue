<script setup lang="ts">
// Actuation editor: switch illustration (cap sinks to the actuation depth) + vertical travel slider
// with a mm ruler and dead-zone bands. 0 mm is at the top, deeper is lower.
import { computed, useId } from 'vue';
import Slider from '../ui/Slider.vue';
import { formatMm } from '../ui/NumberField.vue';

const props = defineProps<{
  /** null = mixed (shows `range`). */
  value: number | null;
  range: [number, number];
  min: number;
  max: number;
  step: number;
  decimals: number;
  deadTop: number | null;
  deadBottom: number | null;
  label: string;
  describedby?: string;
  disabled?: boolean;
}>();
const emit = defineEmits<{ update: [number]; commit: [number]; step: [number] }>();
const illustrationId = useId();

const CAP_TRAVEL = 28; // px the illustrated cap moves down at full travel

const shown = computed(() => props.value ?? props.range[0]);
const ratio = computed(() => Math.min(1, Math.max(0, shown.value / props.max)));
/** Spring from the moving magnet down to the PCB: shortens as the stem travels. */
const springPath = computed(() => {
  const top = 152 + ratio.value * CAP_TRAVEL;
  const bottom = 208;
  const coils = 7;
  const step = (bottom - top) / (coils * 2);
  let d = `M66 ${top.toFixed(2)}`;
  for (let i = 1; i < coils * 2; i++) d += ` L${i % 2 ? 53 : 79} ${(top + i * step).toFixed(2)}`;
  return `${d} L66 ${bottom}`;
});
/** Same mapping as the vertical Slider: `min` at the top, `max` at the bottom. */
const pctNum = (v: number) => Math.min(100, Math.max(0, props.max === props.min ? 0 : ((v - props.min) / (props.max - props.min)) * 100));
const pct = (v: number) => `${pctNum(v)}%`;
const deadBottomPct = computed(() => `${100 - pctNum(props.max - (props.deadBottom ?? 0))}%`);
const ticks = computed(() => {
  const out: { v: number; major: boolean }[] = [];
  for (let v = 0; v <= props.max + 1e-6; v += 0.25) if (v >= props.min - 1e-6) out.push({ v: Number(v.toFixed(2)), major: Math.abs(v % 1) < 1e-6 || Math.abs((v % 1) - 0.5) < 1e-6 });
  return out;
});
</script>

<template>
  <div class="te" :class="{ 'te--disabled': disabled }">
    <svg class="te__switch" viewBox="0 0 132 236" aria-hidden="true">
      <defs>
        <linearGradient :id="`${illustrationId}-cap`" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="var(--ill-cap-top)" />
          <stop offset="1" stop-color="var(--ill-cap-bottom)" />
        </linearGradient>
        <linearGradient :id="`${illustrationId}-capface`" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="var(--ill-hi)" />
          <stop offset=".6" stop-color="var(--ill-cap-top)" stop-opacity=".28" />
          <stop offset="1" stop-color="var(--ill-cap-bottom)" stop-opacity=".62" />
        </linearGradient>
        <linearGradient :id="`${illustrationId}-house`" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="var(--ill-house-top)" />
          <stop offset="1" stop-color="var(--ill-house-bottom)" />
        </linearGradient>
        <linearGradient :id="`${illustrationId}-stem`" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="var(--ill-stem)" />
          <stop offset=".45" stop-color="var(--ill-hi)" />
          <stop offset="1" stop-color="var(--ill-stem)" />
        </linearGradient>
        <linearGradient :id="`${illustrationId}-spring`" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="var(--ill-stem)" />
          <stop offset=".35" stop-color="var(--fg-2)" />
          <stop offset="1" stop-color="var(--ill-stem)" />
        </linearGradient>
        <linearGradient :id="`${illustrationId}-pcb`" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="var(--ill-house-top)" />
          <stop offset="1" stop-color="var(--ill-house-bottom)" />
        </linearGradient>
        <radialGradient :id="`${illustrationId}-glow`">
          <stop offset="0" stop-color="var(--m-actuation)" stop-opacity=".5" />
          <stop offset=".55" stop-color="var(--m-actuation)" stop-opacity=".14" />
          <stop offset="1" stop-color="var(--m-actuation)" stop-opacity="0" />
        </radialGradient>
        <clipPath :id="`${illustrationId}-window`">
          <path d="M45 159h42v38a4 4 0 0 1-4 4H49a4 4 0 0 1-4-4Z" />
        </clipPath>
      </defs>

      <!-- ground shadow -->
      <ellipse cx="66" cy="229" rx="52" ry="4.5" fill="var(--ill-shade)" opacity=".38" />

      <!-- PCB with Hall sensor -->
      <path d="M12 214h108a4 4 0 0 1 4 4v5a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4v-5a4 4 0 0 1 4-4Z" :fill="`url(#${illustrationId}-pcb)`" stroke="var(--line-2)" />
      <path d="M22 220h20M90 220h20M58 220h4M72 220h4" stroke="var(--m-actuation)" stroke-opacity=".35" stroke-width="1.2" />
      <circle cx="30" cy="222" r="1.4" fill="var(--fg-4)" />
      <circle cx="102" cy="222" r="1.4" fill="var(--fg-4)" />
      <circle cx="66" cy="208" r="28" :fill="`url(#${illustrationId}-glow)`" />
      <rect x="54" y="207" width="24" height="7" rx="2" fill="var(--fg-4)" />
      <rect x="54" y="207" width="24" height="2" rx="1" fill="var(--m-actuation)" opacity=".8" />

      <!-- plate -->
      <path d="M8 146h116v8H8z" fill="var(--ill-plate)" stroke="var(--line-2)" />
      <path d="M12 150h108" stroke="var(--ill-hi)" stroke-width="1" opacity=".7" />

      <!-- bottom housing, cut away to show the spring -->
      <path d="M31 150h70l6 10v40a7 7 0 0 1-7 7H37a7 7 0 0 1-7-7v-40Z" :fill="`url(#${illustrationId}-house)`" stroke="var(--line-2)" />
      <path d="M31 150h70l6 10" fill="none" stroke="var(--ill-hi)" stroke-opacity=".7" stroke-width="1.2" />
      <path d="M45 159h42v38a4 4 0 0 1-4 4H49a4 4 0 0 1-4-4Z" fill="var(--ill-house-bottom)" stroke="var(--line-1)" />
      <path d="M45 159h42" stroke="var(--ill-shade)" stroke-width="1.5" />
      <circle cx="38" cy="199" r="1.8" fill="none" stroke="var(--fg-4)" />
      <circle cx="94" cy="199" r="1.8" fill="none" stroke="var(--fg-4)" />
      <g :clip-path="`url(#${illustrationId}-window)`">
        <path :d="springPath" fill="none" :stroke="`url(#${illustrationId}-spring)`" stroke-width="2" stroke-linejoin="round" />
      </g>

      <!-- top housing with stem slot -->
      <path d="M36 114h60l8 12v24H28v-24Z" :fill="`url(#${illustrationId}-house)`" stroke="var(--line-2)" />
      <path d="M36 114h60l8 12" fill="none" stroke="var(--ill-hi)" stroke-opacity=".75" stroke-width="1.2" />
      <rect x="54" y="112" width="24" height="38" rx="3" fill="var(--ill-house-bottom)" />

      <!-- moving stem, magnet and keycap -->
      <g class="te__moving" :style="{ transform: `translateY(${ratio * CAP_TRAVEL}px)` }">
        <rect x="56" y="98" width="20" height="48" rx="3" :fill="`url(#${illustrationId}-stem)`" stroke="var(--line-2)" />
        <path d="M62 102v40" stroke="var(--ill-hi)" stroke-width="1.2" stroke-linecap="round" />
        <rect x="50" y="142" width="32" height="10" rx="2.5" fill="var(--fg-4)" stroke="var(--line-2)" />
        <path d="M52 144h28" stroke="var(--m-actuation)" stroke-width="1.4" stroke-linecap="round" />
        <path d="M22 100q-5.6 0-4.4-7L27 52q1.2-5 6-5h66q4.8 0 6 5l9.4 41q1.2 7-4.4 7Z" :fill="`url(#${illustrationId}-cap)`" stroke="var(--line-3)" stroke-width="1.4" />
        <path d="M30 50q.4-3 3.6-3h60.8q3.2 0 3.6 3l4 28q.4 3-2.8 3H32.8q-3.2 0-2.8-3Z" :fill="`url(#${illustrationId}-capface)`" stroke="var(--ill-edge)" stroke-width="1" />
        <path d="M34 49h64" stroke="var(--ill-hi)" stroke-width="1.6" stroke-linecap="round" />
        <path d="M22 97.5h88" stroke="var(--ill-shade)" stroke-width="1.6" stroke-linecap="round" opacity=".55" />
        <path d="M20 94.5 27 53M112 94.5 105 53" stroke="var(--ill-shade)" stroke-width="1.2" stroke-linecap="round" opacity=".35" />
      </g>
    </svg>

    <div class="te__scale">
      <div class="te__ruler">
        <span
          v-for="tk in ticks"
          :key="tk.v"
          class="te__tick"
          :class="{ 'te__tick--major': tk.major }"
          :style="{ top: pct(tk.v) }"
        ><span v-if="tk.major" class="te__ticklabel num">{{ tk.v.toFixed(1) }}</span></span>
      </div>
      <div class="te__track">
        <div v-if="deadTop" class="te__dead" :style="{ top: '0', height: pct(deadTop) }" />
        <div v-if="deadBottom" class="te__dead" :style="{ bottom: '0', height: deadBottomPct }" />
        <div class="te__mark" :style="{ top: pct(shown) }" />
        <Slider
          :model-value="shown"
          :min="min"
          :max="max"
          :step="step"
          :fine-step="step"
          :page-step="0.1"
          orientation="vertical"
          :label="label"
          :describedby="describedby"
          :disabled="disabled"
          :range="value === null ? range : null"
          :format="(v) => `${formatMm(v, decimals)} mm`"
          relative
          @step="emit('step', $event)"
          @update:model-value="emit('update', $event)"
          @commit="emit('commit', $event)"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.te { display: flex; align-items: stretch; gap: var(--s-4); height: 236px; }
.te--disabled { opacity: 0.5; }
.te__switch { width: 132px; height: 236px; flex: none; }
.te__moving { transition: transform var(--t-med) var(--ease); }
.te__scale { display: flex; gap: 6px; padding: 10px 0; }
.te__ruler { position: relative; width: 34px; }
.te__tick {
  position: absolute;
  right: 0;
  width: 5px;
  height: 1px;
  background: var(--fg-4);
}
.te__tick--major { width: 9px; background: var(--fg-3); }
.te__ticklabel {
  position: absolute;
  right: 13px;
  top: -7px;
  font-size: var(--fs-caption);
  color: var(--fg-3);
}
.te__track { position: relative; width: 28px; }
.te__track :deep(.sl) { position: absolute; left: 4px; top: 0; height: 100%; }
.te__dead {
  position: absolute;
  left: 0;
  right: 0;
  background: repeating-linear-gradient(135deg, color-mix(in srgb, var(--m-deadzone) 34%, transparent) 0 3px, transparent 3px 6px);
  border-radius: 3px;
}
.te__mark {
  position: absolute;
  left: -4px;
  right: -8px;
  height: 1px;
  background: var(--m-actuation);
  transition: top var(--t-fast) var(--ease);
}
</style>
