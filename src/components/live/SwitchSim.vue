<script setup lang="ts">
// Side cut-away of a Hall-effect switch (left) and a magnified travel gauge (right). 0 mm is at the top,
// deeper is lower. The page feeds new props once per animation frame; nothing here animates on its own.
import { computed } from 'vue';
import type { ActuationSettings } from '../../stores/live';
import { releasePoint } from '../../stores/live';
import { fmtMm } from '../../data/keycapActuation';
import { isRtMode } from '../../protocol';
import { t } from '../../i18n/vi';

const props = withDefaults(defineProps<{
  travel: number;
  peak: number;
  range: number;
  settings: ActuationSettings | null;
  /** RT dynamic lines (mm) from the actuation model. */
  resetAt: number | null;
  reactuateAt: number | null;
  /** Firmware status: the key is actuated. */
  actuated: boolean;
  label: string;
  decimals?: number;
}>(), { decimals: 2 });

// gauge geometry (viewBox units)
const GY0 = 34;
const GY1 = 346;
const TRACK_X = 236;
const TRACK_W = 16;
const LABEL_X = 276;
const LABEL_GAP = 14;
// switch geometry
const STEM_TRAVEL = 32; // the cap rests on the housing (y 116/118) and sinks into it at full travel
const FLOOR_Y = 280;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const ratio = computed(() => clamp01(props.travel / props.range));
const gy = (mm: number) => GY0 + clamp01(mm / props.range) * (GY1 - GY0);
const d = computed(() => ratio.value * STEM_TRAVEL);

const ticks = computed(() => {
  const out: { y: number; major: boolean; label?: string }[] = [];
  const n = Math.floor(props.range * 10 + 1e-6);
  for (let i = 0; i <= n; i++) {
    const major = i % 5 === 0;
    out.push({ y: gy(i / 10), major, label: major ? (i / 10).toFixed(1) : undefined });
  }
  return out;
});

type Kind = 'act' | 'rel' | 'reset' | 'react' | 'dead';
interface Marker { mm: number; text: string; kind: Kind }

const markers = computed<Marker[]>(() => {
  const s = props.settings;
  if (!s) return [];
  const f = (v: number) => fmtMm(v, props.decimals);
  const out: Marker[] = [];
  if (isRtMode(s.mode)) {
    out.push({ mm: s.rtFirstTouch, text: `${t('live.mFirst')} ${f(s.rtFirstTouch)}`, kind: 'act' });
    if (props.resetAt !== null) out.push({ mm: props.resetAt, text: `${t('live.mReset')} ${f(props.resetAt)}`, kind: 'reset' });
    if (props.reactuateAt !== null) out.push({ mm: props.reactuateAt, text: `${t('live.mReactuate')} ${f(props.reactuateAt)}`, kind: 'react' });
  } else {
    out.push({ mm: s.normalPress, text: `${t('live.mActuation')} ${f(s.normalPress)}`, kind: 'act' });
    const rel = releasePoint(s);
    if (Math.abs(rel - s.normalPress) > 0.0005) out.push({ mm: rel, text: `${t('live.mRelease')} ${f(rel)}`, kind: 'rel' });
  }
  if (s.pressDeadStroke > 0) out.push({ mm: s.pressDeadStroke, text: `${t('live.mDeadTop')} ${f(s.pressDeadStroke)}`, kind: 'dead' });
  if (s.releaseDeadStroke > 0) {
    out.push({ mm: s.range - s.releaseDeadStroke, text: `${t('live.mDeadBottom')} ${f(s.releaseDeadStroke)}`, kind: 'dead' });
  }
  return out;
});

/** Label positions: sorted by depth and pushed apart so they never overlap. */
const labelled = computed(() => {
  const list = markers.value.map((m) => ({ ...m, y: gy(m.mm), ly: gy(m.mm) })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < list.length; i++) list[i].ly = Math.max(list[i].ly, list[i - 1].ly + LABEL_GAP);
  const over = list.length ? list[list.length - 1].ly - (GY1 + 4) : 0;
  if (over > 0) for (const m of list) m.ly -= over;
  return list;
});

const deadTop = computed(() => (props.settings && props.settings.pressDeadStroke > 0 ? gy(props.settings.pressDeadStroke) - GY0 : 0));
const deadBottom = computed(() => (props.settings && props.settings.releaseDeadStroke > 0 ? GY1 - gy(props.range - props.settings.releaseDeadStroke) : 0));

/** Zig-zag spring between the moving magnet and the housing floor; compresses as the stem goes down. */
const spring = computed(() => {
  const top = 232 + d.value;
  const coils = 8;
  const step = (FLOOR_Y - top) / (coils * 2);
  let p = `M100 ${top}`;
  for (let i = 1; i < coils * 2; i++) p += ` L${i % 2 ? 80 : 120} ${top + i * step}`;
  return `${p} L100 ${FLOOR_Y}`;
});
const field = computed(() => 0.12 + ratio.value * 0.7);
</script>

<template>
  <svg class="sim" :class="{ 'sim--on': actuated }" viewBox="0 0 440 380" role="img" :aria-label="label">
    <defs>
      <linearGradient id="sim-cap" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="var(--ill-cap-top)" />
        <stop offset="1" stop-color="var(--ill-cap-bottom)" />
      </linearGradient>
      <linearGradient id="sim-house" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="var(--ill-house-top)" />
        <stop offset="1" stop-color="var(--ill-house-bottom)" />
      </linearGradient>
      <linearGradient id="sim-fill" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="var(--m-actuation)" stop-opacity=".06" />
        <stop offset="1" stop-color="var(--m-actuation)" stop-opacity=".38" />
      </linearGradient>
      <pattern id="sim-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="3" height="6" fill="var(--m-deadzone)" opacity=".26" />
      </pattern>
      <linearGradient id="sim-capface" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="var(--ill-hi)" />
        <stop offset=".6" stop-color="var(--ill-cap-top)" stop-opacity=".28" />
        <stop offset="1" stop-color="var(--ill-cap-bottom)" stop-opacity=".62" />
      </linearGradient>
      <linearGradient id="sim-stem" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="var(--ill-stem)" />
        <stop offset=".45" stop-color="var(--ill-hi)" />
        <stop offset="1" stop-color="var(--ill-stem)" />
      </linearGradient>
      <linearGradient id="sim-spring" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="var(--ill-stem)" />
        <stop offset=".35" stop-color="var(--fg-2)" />
        <stop offset="1" stop-color="var(--ill-stem)" />
      </linearGradient>
      <linearGradient id="sim-pcb" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="var(--ill-house-top)" />
        <stop offset="1" stop-color="var(--ill-house-bottom)" />
      </linearGradient>
      <radialGradient id="sim-glow">
        <stop offset="0" stop-color="var(--m-actuation)" stop-opacity=".5" />
        <stop offset=".55" stop-color="var(--m-actuation)" stop-opacity=".14" />
        <stop offset="1" stop-color="var(--m-actuation)" stop-opacity="0" />
      </radialGradient>
      <clipPath id="sim-window">
        <path d="M45 162h110v112a5 5 0 0 1-5 5H50a5 5 0 0 1-5-5Z" />
      </clipPath>
    </defs>

    <!-- ===== switch cut-away ===== -->
    <!-- ground shadow -->
    <ellipse cx="100" cy="318" rx="82" ry="7" fill="var(--ill-shade)" opacity=".35" />

    <!-- PCB with Hall sensor -->
    <path d="M12 296h176a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4v-8a4 4 0 0 1 4-4Z" fill="url(#sim-pcb)" stroke="var(--line-2)" />
    <path d="M26 303h28M146 303h28M92 303h6M102 303h6" stroke="var(--m-actuation)" stroke-opacity=".35" stroke-width="1.2" />
    <circle cx="48" cy="306" r="1.8" fill="var(--fg-4)" />
    <circle cx="152" cy="306" r="1.8" fill="var(--fg-4)" />
    <circle cx="100" cy="288" r="38" fill="url(#sim-glow)" />
    <rect x="84" y="286" width="32" height="9" rx="2" class="sim__sensor" />
    <rect x="84" y="286" width="32" height="2" rx="1" fill="var(--m-actuation)" opacity=".8" />

    <!-- plate -->
    <path d="M8 146h184v9H8z" fill="var(--ill-plate)" stroke="var(--line-2)" />
    <path d="M13 150h174" stroke="var(--ill-hi)" stroke-width="1" opacity=".7" />

    <!-- bottom housing, cut away to show the spring -->
    <path d="M32 152h136l8 12v112a9 9 0 0 1-9 9H33a9 9 0 0 1-9-9V164Z" fill="url(#sim-house)" stroke="var(--line-2)" />
    <path d="M32 152h136l8 12" fill="none" stroke="var(--ill-hi)" stroke-opacity=".7" stroke-width="1.2" />
    <path d="M45 162h110v112a5 5 0 0 1-5 5H50a5 5 0 0 1-5-5Z" fill="var(--ill-house-bottom)" stroke="var(--line-1)" />
    <path d="M45 162h110" stroke="var(--ill-shade)" stroke-width="1.5" />
    <circle cx="39" cy="270" r="2" fill="none" stroke="var(--fg-4)" />
    <circle cx="161" cy="270" r="2" fill="none" stroke="var(--fg-4)" />
    <g clip-path="url(#sim-window)">
      <path :d="spring" fill="none" stroke="url(#sim-spring)" stroke-width="2.4" stroke-linejoin="round" />
    </g>

    <!-- top housing with stem slot -->
    <path d="M38 118h124l10 34H28Z" fill="url(#sim-house)" stroke="var(--line-2)" />
    <path d="M38 118h124l10 34" fill="none" stroke="var(--ill-hi)" stroke-opacity=".75" stroke-width="1.2" />
    <rect x="85" y="116" width="30" height="38" rx="3" fill="var(--ill-house-bottom)" />

    <!-- Hall field -->
    <g class="sim__field" :style="{ opacity: field }">
      <path :d="`M86 ${234 + d} C 62 ${260 + d / 2}, 62 284, 92 288`" />
      <path :d="`M114 ${234 + d} C 138 ${260 + d / 2}, 138 284, 108 288`" />
    </g>

    <!-- moving part: stem, magnet and keycap -->
    <g :transform="`translate(0 ${d})`">
      <rect x="88" y="114" width="24" height="104" rx="3.5" fill="url(#sim-stem)" stroke="var(--line-2)" stroke-width="1.2" />
      <path d="M94 120v92" stroke="var(--ill-hi)" stroke-width="1.4" stroke-linecap="round" />
      <rect x="82" y="216" width="36" height="16" rx="3" class="sim__magnet" />
      <path d="M86 220h28" stroke-width="1.6" stroke-linecap="round" class="sim__magline" />
      <path
        class="sim__cap"
        d="M24 116q-6 0-4.8-7L30 58q1.4-6 7-6h126q5.6 0 7 6l10.8 51q1.2 7-4.8 7Z"
        fill="url(#sim-cap)"
      />
      <path d="M38 61q.4-4 4.6-4h114.8q4.2 0 4.6 4l5 36q.4 4-3.8 4H36.8q-4.2 0-3.8-4Z" fill="url(#sim-capface)" stroke="var(--ill-edge)" stroke-width="1" />
      <path d="M44 59h112" stroke="var(--ill-hi)" stroke-width="2" stroke-linecap="round" />
      <path d="M24 113.5h152" stroke="var(--ill-shade)" stroke-width="2" stroke-linecap="round" opacity=".55" />
      <path d="M21 108 30 60M179 108 170 60" stroke="var(--ill-shade)" stroke-width="1.4" stroke-linecap="round" opacity=".35" />
    </g>

    <!-- divider -->
    <path d="M204 20 V360" stroke="var(--line-1)" />

    <!-- ===== gauge ===== -->
    <g class="sim__ticks">
      <template v-for="(tk, i) in ticks" :key="i">
        <path :d="`M${TRACK_X - (tk.major ? 9 : 5)} ${tk.y} H${TRACK_X - 2}`" :class="{ major: tk.major }" />
        <text v-if="tk.label" :x="TRACK_X - 13" :y="tk.y + 3.5" text-anchor="end">{{ tk.label }}</text>
      </template>
    </g>
    <rect :x="TRACK_X" :y="GY0" :width="TRACK_W" :height="GY1 - GY0" rx="4" fill="var(--bg-3)" stroke="var(--line-1)" />
    <rect v-if="deadTop > 0" :x="TRACK_X" :y="GY0" :width="TRACK_W" :height="deadTop" fill="url(#sim-hatch)">
      <title>{{ t('live.mDeadTop') }}</title>
    </rect>
    <rect v-if="deadBottom > 0" :x="TRACK_X" :y="GY1 - deadBottom" :width="TRACK_W" :height="deadBottom" fill="url(#sim-hatch)">
      <title>{{ t('live.mDeadBottom') }}</title>
    </rect>
    <!-- live fill -->
    <rect :x="TRACK_X + 1" :y="GY0" :width="TRACK_W - 2" :height="Math.max(0, gy(travel) - GY0)" rx="3" fill="url(#sim-fill)" />
    <!-- peak of this press -->
    <path v-if="peak > 0.05" :d="`M${TRACK_X + TRACK_W + 2} ${gy(peak)} l6 -4 v8 z`" fill="var(--fg-3)" />

    <!-- markers -->
    <g v-for="m in labelled" :key="m.kind + m.text" class="sim__marker" :class="`sim__marker--${m.kind}`">
      <path :d="`M${TRACK_X - 4} ${m.y} H${TRACK_X + TRACK_W + 12} L${LABEL_X - 4} ${m.ly}`" fill="none" />
      <text :x="LABEL_X" :y="m.ly + 4">{{ m.text }}</text>
    </g>

    <!-- stem position -->
    <path :d="`M${TRACK_X - 6} ${gy(travel)} H${TRACK_X + TRACK_W + 6}`" class="sim__head" />
  </svg>
</template>

<style scoped>
.sim { display: block; width: 100%; max-width: 484px; height: auto; overflow: visible; }
.sim__cap { stroke: var(--line-3); transition: stroke var(--t-fast) var(--ease); }
.sim--on .sim__cap { stroke: var(--m-actuation); }
.sim__magnet { fill: var(--fg-4); transition: fill var(--t-fast) var(--ease); }
.sim--on .sim__magnet { fill: var(--m-actuation); }
.sim__magline { stroke: var(--fg-3); transition: stroke var(--t-fast) var(--ease); }
.sim--on .sim__magline { stroke: var(--m-actuation); }
.sim__sensor { fill: var(--fg-4); transition: fill var(--t-fast) var(--ease); }
.sim--on .sim__sensor { fill: var(--m-actuation); }
.sim__field path { fill: none; stroke: var(--m-actuation); stroke-width: 1; stroke-dasharray: 3 3; }
.sim__ticks path { stroke: var(--fg-4); }
.sim__ticks path.major { stroke: var(--fg-3); }
.sim__ticks text { font-size: var(--fs-caption); fill: var(--fg-3); font-variant-numeric: tabular-nums; }
.sim__marker path { stroke-width: 1.5; }
.sim__marker text { font-size: var(--fs-caption); font-weight: 500; font-variant-numeric: tabular-nums; }
.sim__marker--act path { stroke: var(--m-actuation); }
.sim__marker--act text { fill: var(--m-actuation); }
.sim__marker--rel path { stroke: var(--m-release); stroke-dasharray: 4 3; }
.sim__marker--rel text { fill: var(--m-release); }
.sim__marker--reset path { stroke: var(--m-release); stroke-dasharray: 4 3; }
.sim__marker--reset text { fill: var(--m-release); }
.sim__marker--react path { stroke: var(--m-press); stroke-dasharray: 4 3; }
.sim__marker--react text { fill: var(--m-press); }
.sim__marker--dead path { stroke: var(--m-deadzone); stroke-width: 1; opacity: 0.5; }
.sim__marker--dead text { fill: var(--m-deadzone); font-size: var(--fs-caption); }
.sim__head { stroke: var(--fg-1); stroke-width: 2; stroke-linecap: round; }
.sim--on .sim__head { stroke: var(--acc); }
</style>
