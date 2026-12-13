<script setup lang="ts">
// Quick Settings (G2-A): the approved reference workspace. The complete device keyboard selects the scope; the three
// panels edit Actuation, Rapid Trigger and Deadzones on that scope through the existing controlled controls and the
// existing performance store actions (one history entry per gesture, the 350 ms automatic synchronization and read-back
// verification are the store's). The former Overview statistics, switch warnings, shortcuts and device line stay below.
// Reads are cached: perf.load() and settings.load() only read on the first visit or after a profile change.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { Component } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import type { RouteLocationRaw } from 'vue-router';
import {
  IconAlertOctagon, IconAlertTriangle, IconArrowRight, IconCircleCheck, IconInfoCircle, IconRefresh, IconSettings,
} from '@tabler/icons-vue';
import {
  NavActuation, NavCalibration, NavMacro, NavProfiles, NavRapid, NavRemap, NavRgb, NavTest,
} from '../components/icons/NavIcons';
import PageLayout from '../components/shell/PageLayout.vue';
import KeyboardView from '../components/keyboard/KeyboardView.vue';
import SelectionLegend from '../components/keyboard/SelectionLegend.vue';
import { legendSentence } from '../components/keyboard/SelectionBar.vue';
import StatTile from '../components/overview/StatTile.vue';
import Button from '../components/ui/Button.vue';
import Card from '../components/ui/Card.vue';
import Slider from '../components/ui/Slider.vue';
import NumberField, { decimalsFor, formatMm } from '../components/ui/NumberField.vue';
import Switch from '../components/ui/Switch.vue';
import AnimatedNumber from '../components/ui/AnimatedNumber.vue';
import InfoTip from '../components/ui/InfoTip.vue';
import TravelEditor from '../components/performance/TravelEditor.vue';
import { useQuickEditors } from '../components/performance/quickEditors';
import { useDeviceStore } from '../stores/device';
import { usePerformanceStore } from '../stores/performance';
import { useSettingsStore } from '../stores/settings';
import { useSelectionStore } from '../stores/selection';
import { LIMITS } from '../stores/performance';
import { POLLING_RATE_HZ } from '../protocol';
import type { PhysicalKey } from '../protocol';
import { actuationStats, actuationText, rtCount as rtKeyCount } from '../data/overviewStats';
import {
  actBadge, actBadgeIcon, actBadgeTitle, actFill, actSublabel, actuationLegend, capDecimals, fmtMm, uncalFlagFor,
} from '../data/keycapActuation';
import { t } from '../i18n/vi';
import type { MessageKey } from '../i18n/vi';
import { foundationText as ft } from '../i18n/foundation';

const device = useDeviceStore();
const perf = usePerformanceStore();
const settings = useSettingsStore();
const sel = useSelectionStore();
const router = useRouter();
const qk = useQuickEditors();
const isGeneric = computed(() => device.support === 'generic');
const profilesUnknown = computed(() => isGeneric.value && device.unknown.profiles);

/** Part G (the Profiles page) is in the app: the Profile tile link and the 8th shortcut. */
const hasProfiles = router.hasRoute('profiles');
const PROFILES: RouteLocationRaw = { name: 'profiles' };
const SWITCH_TAB: RouteLocationRaw = { path: '/performance', query: { tab: 'switch' } };
const CALIBRATION: RouteLocationRaw = { path: '/performance', query: { tab: 'calibration' } };

// ----- data: the keyboard first, then the device settings; both cached, so a return reads nothing
let offProfile: (() => void) | undefined;
onMounted(async () => {
  offProfile = device.onProfileChanged(() => void perf.load(true));
  await perf.load();
  if (!settings.loaded && !settings.loading) void settings.load();
});
onBeforeUnmount(() => offProfile?.());

const decimals = computed(() => capDecimals(device.rtPrecision));
const editDecimals = qk.decimals;
const loaded = computed(() => !perf.loading && !perf.loadError && Object.keys(perf.values).length > 0);
const waitText = computed(() => (perf.loading ? t('ov.reading') : t('ov.notRead')));
const total = computed(() => device.keys.length);

// ----- overview tiles (§3.3, §3.4)
const stats = computed(() => (loaded.value ? actuationStats(perf.values, decimals.value) : null));
const actValue = computed(() => (stats.value ? actuationText(stats.value, decimals.value) : null));
const actSub = computed(() => {
  const s = stats.value;
  if (!s) return '';
  return s.modeCount === s.count ? t('ov.actAll', { n: s.count }) : t('ov.actMost', { v: fmtMm(s.mode, decimals.value), n: s.modeCount });
});
const rt = computed(() => rtKeyCount(perf.values));
const rtWidth = computed(() => `${total.value ? (100 * rt.value) / total.value : 0}%`);
const UNCAL_NAMES = 3;
const uncalNames = computed(() => {
  const ids = perf.needsCal;
  const names = ids.slice(0, UNCAL_NAMES).map((id) => device.legend(device.keys[id])).join(', ');
  return ids.length > UNCAL_NAMES ? `${names} +${ids.length - UNCAL_NAMES}` : names;
});
const swCheckCount = computed(() => perf.lostKeys.length + perf.staleKeys.length);

// ----- keyboard: the Actuation view's caps (same data functions as the Travel workspace)
function sublabel(k: PhysicalKey) {
  const p = perf.values[k.id];
  return p ? actSublabel(p, decimals.value) : undefined;
}
function badge(k: PhysicalKey) {
  const p = perf.values[k.id];
  return p ? actBadge(p) : undefined;
}
function badgeIcon(k: PhysicalKey) {
  const p = perf.values[k.id];
  return p ? actBadgeIcon(p) : undefined;
}
function badgeTitle(k: PhysicalKey) {
  const p = perf.values[k.id];
  return p ? actBadgeTitle(p, decimals.value) : undefined;
}
function fill(k: PhysicalKey) {
  const p = perf.values[k.id];
  return p ? actFill(p) : undefined;
}
const uncalFlag = (k: PhysicalKey) => (isGeneric.value ? undefined : uncalFlagFor(perf.needsCal, k.id));
const shows = computed(() => actuationLegend(device.keys.map((k) => perf.values[k.id]).filter(Boolean), isGeneric.value ? 0 : perf.needsCal.length, true));
const plain = computed(() => legendSentence(shows.value));

// ----- scope wording (R2: one centred line under the board)
const scopeText = computed(() => (qk.scoped.value ? t('qk.selected', { n: qk.scopeCount.value }) : t('qk.allKeys', { n: qk.allCount.value })));
const lowAct = computed(() => qk.act.value.range[0] < 0.05 - 1e-9 && qk.ids.value.length > 0);
const lowRt = computed(() => qk.anyRt.value && (qk.rtPress.value.range[0] < 0.05 - 1e-9 || qk.rtRelease.value.range[0] < 0.05 - 1e-9));
const fmtEdit = (v: number) => formatMm(v, editDecimals.value);
const sliderText = (v: number) => `${formatMm(v, editDecimals.value)} mm`;

// ----- Rapid Trigger display state (view only; never sent anywhere). A local choice of split editing, re-derived when
// the scope changes; the actual stored values always decide the values shown.
const separateWanted = ref<boolean | null>(null);
watch(() => qk.ids.value.join(','), () => { separateWanted.value = null; });
const separate = computed(() => separateWanted.value ?? !qk.rtLinked.value);
function setSeparate(on: boolean): void {
  separateWanted.value = on;
}

const modeOn = computed(() => qk.anyRt.value);
const modeMixed = computed(() => qk.mode.value === null && qk.recsLength.value > 0);
function setRtEnabled(on: boolean): void {
  qk.gesture(() => qk.setModeRt(on));
}
function setContinuous(on: boolean): void {
  qk.gesture(() => qk.setContinuous(on));
}

// ----- actuation edits
function setActuation(v: number, gesture = true): void {
  const before = qk.ids.value.length;
  qk.setActuation(v, gesture);
  if (!gesture) qk.announce(before);
}
function stepActuation(d: number): void { qk.stepActuation(d); }
function setRt(which: 'rtPress' | 'rtRelease', v: number, gesture = true): void {
  const before = qk.ids.value.length;
  qk.setRt(which, v, !separate.value, gesture);
  if (!gesture) qk.announce(before);
}
function stepRt(which: 'rtPress' | 'rtRelease', d: number): void { qk.stepRt(which, d, !separate.value); }
function setDead(which: 'pressDeadStroke' | 'releaseDeadStroke', v: number, gesture = true): void {
  const before = qk.ids.value.length;
  qk.setDead(which, v, gesture);
  if (!gesture) qk.announce(before);
}
function stepDead(which: 'pressDeadStroke' | 'releaseDeadStroke', d: number): void { qk.stepDead(which, d); }

function selectAll(): void { sel.all(); }
function discard(): void { sel.clear(); }

// ----- shortcuts (§3.8): the same icon and tone as the page's sidebar item / tab
const SHORTCUTS = computed(() => {
  const all: { to: RouteLocationRaw; icon: Component; tone: string; name: MessageKey; desc: MessageKey }[] = [
    { to: '/performance', icon: NavActuation, tone: 'var(--f-performance)', name: 'page.performance', desc: 'ov.dPerformance' },
    { to: '/keymap', icon: NavRemap, tone: 'var(--f-keymap)', name: 'page.keymap', desc: 'ov.dKeymap' },
    { to: '/lighting', icon: NavRgb, tone: 'var(--f-lighting)', name: 'page.lighting', desc: 'ov.dLighting' },
    { to: '/macro', icon: NavMacro, tone: 'var(--f-macro)', name: 'page.macro', desc: 'ov.dMacro' },
    { to: { path: '/performance', query: { tab: 'test' } }, icon: NavTest, tone: 'var(--f-live)', name: 'ptab.test', desc: 'ov.dTest' },
    { to: CALIBRATION, icon: NavCalibration, tone: 'var(--f-calibration)', name: 'swp.tabCalibration', desc: 'ov.dCalibration' },
    { to: PROFILES, icon: NavProfiles, tone: 'var(--f-profiles)', name: 'page.profiles', desc: 'ov.dProfiles' },
    { to: '/settings', icon: IconSettings, tone: 'var(--f-settings)', name: 'page.settings', desc: 'ov.dSettings' },
  ];
  return all.filter((s) => (hasProfiles || s.to !== PROFILES) && (!isGeneric.value || s.to !== CALIBRATION));
});

// ----- device line (§3.9)
const boardText = computed(() => (device.info?.boardIdHex ? `0x${device.info.boardIdHex.toUpperCase()}` : '—'));
const protocolText = computed(() => {
  const v = device.version;
  return v ? `${v.main}.${v.sub}.${v.hardware}.${v.software}` : '—';
});
const pollingText = computed(() => (settings.loaded && (!isGeneric.value || settings.answered.pollingRate)
  ? `${POLLING_RATE_HZ[settings.pollingRate] ?? settings.pollingRate} Hz`
  : '—'));
const featuresText = computed(() => {
  if (device.unknown.features || !device.features) return t('mkb.common.noAnswer');
  const f = device.features;
  const parts: string[] = [];
  if (f.axis.magnetic) parts.push('Magnetic');
  if (f.axis.magnetic3D) parts.push('3D Magnetic');
  if (f.axis.mechanical) parts.push('Mechanical');
  if (f.axis.optical) parts.push('Optical');
  if (f.axis.inductive) parts.push('Inductive');
  if (f.connection.usb) parts.push('USB');
  if (f.connection.usb3) parts.push('USB 3');
  if (f.connection.wireless24) parts.push('2.4G');
  if (f.connection.bluetooth) parts.push('Bluetooth');
  if (f.basic.rgb) parts.push('RGB');
  if (f.basic.knob) parts.push('Knob');
  for (const [k, on] of Object.entries(f.extended)) if (on) parts.push(k);
  return parts.length ? parts.join(' · ') : t('mkb.common.unknown');
});
const hasNoKeys = computed(() => isGeneric.value && !device.keys.length);
/** The connected device's identity line (the former hero's content, kept above the reference board). */
const genericSub = computed(() => (isGeneric.value && device.info
  ? t('mkb.name.cardSub', { board: device.info.boardIdHex.toUpperCase(), fw: device.info.firmware })
  : null));
</script>

<template>
  <PageLayout class="qk-page" :title="ft('quick')">
    <div class="qk">
      <section class="qk__board kb-pin" aria-labelledby="qk-board-title" :aria-busy="perf.loading || undefined">
        <span id="qk-board-title" class="sr-only">{{ ft('quick') }}</span>
        <p v-if="genericSub" class="qk__identity">
          <span class="qk__dot" aria-hidden="true" />
          <span>{{ genericSub }}</span>
        </p>
        <Card v-if="perf.loadError" :title="t('perf.loadFailed')" :subtitle="perf.loadError">
          <div><Button :icon="IconRefresh" @click="perf.load(true)">{{ t('perf.reload') }}</Button></div>
        </Card>
        <template v-else>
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
            selectable
            describedby="qk-kb-hint"
            :style="{ '--metric': 'var(--m-actuation)' }"
          />
          <p class="qk__scope" aria-live="polite">{{ scopeText }}</p>
          <p v-if="perf.loading && !hasNoKeys && !perf.loadError" class="qk__loading num">{{ t('perf.loading', { n: perf.loadedCount, total: device.keys.length }) }}</p>
          <p v-if="loaded && shows.length" class="qk__shows" :title="plain">
            <span class="sr-only">{{ plain }}</span>
            <SelectionLegend :items="shows" />
          </p>
          <span id="qk-kb-hint" hidden>{{ t('qk.keyHint') }}</span>
        </template>
      </section>

      <div class="qk__scroll">
      <div class="qk__head">
        <div class="qk__titles">
          <h2 class="qk__title">{{ ft('quick') }}</h2>
        </div>
        <div class="qk__actions">
          <Button variant="secondary" :disabled="!device.keys.length || qk.scopeCount.value === qk.allCount.value" @click="selectAll">{{ t('qk.selectAll') }}</Button>
          <Button variant="secondary" :disabled="!qk.scoped.value" @click="discard">{{ t('qk.discard') }}</Button>
        </div>
      </div>

      <p v-if="qk.ro.value" class="qk__ro" role="note">
        <IconAlertOctagon :size="16" stroke-width="1.75" aria-hidden="true" /><span>{{ t('perf.readOnly') }}</span>
      </p>

      <div v-if="perf.loading && !perf.loadError" class="qk__panels" aria-busy="true">
        <Card v-for="i in 3" :key="i"><div class="skeleton" style="height: 120px" /></Card>
      </div>
      <p v-if="!perf.loading && !perf.loadError && qk.unknownCount.value" class="qk__unknown" role="note">{{ t('perf.unknownModes', { n: qk.unknownCount.value }) }}</p>
      <p v-if="!perf.loading && !perf.loadError && (qk.unavailableCount.value || !qk.scopeCount.value)" class="qk__unavailable" role="note">{{ t('ov.notRead') }}</p>
      <div v-if="!perf.loading && !perf.loadError && qk.recsLength.value" class="qk__panels">
        <!-- Actuation Point -->
        <Card :title="ft('actuation')" class="qk-panel qk-panel--act">
          <template #actions><InfoTip :text="`${t('qk.actDesc')} ${t('qk.actTip')}`" /></template>
          <div class="qk-act">
            <TravelEditor
              :value="qk.act.value.value"
              :range="qk.act.value.range"
              :min="qk.minMm.value"
              :max="qk.maxTravel.value"
              :step="qk.stepMm.value"
              :decimals="editDecimals"
              :dead-top="qk.deadTop.value.value"
              :dead-bottom="qk.deadBottom.value.value"
              :label="t('perf.actuation')"
              :disabled="qk.ro.value"
              @update="setActuation"
              @step="stepActuation"
              @commit="qk.announce(qk.ids.value.length)"
            />
            <div class="qk-act__readout">
              <div class="qk-big">
                <AnimatedNumber v-if="qk.act.value.value !== null" :value="qk.act.value.value" :decimals="decimalsFor(qk.act.value.value, editDecimals)" />
                <span v-else class="qk-mixed">{{ fmtEdit(qk.act.value.range[0]) }}–{{ fmtEdit(qk.act.value.range[1]) }}</span>
                <span class="qk-unit">mm</span>
              </div>
              <NumberField
                :model-value="qk.act.value.value"
                :min="qk.minMm.value"
                :max="qk.maxTravel.value"
                :step="qk.stepMm.value"
                :fine-step="qk.stepMm.value"
                :decimals="editDecimals"
                :label="t('perf.actuation')"
                :disabled="qk.ro.value"
                relative
                @update:model-value="setActuation($event, false)"
                @step="stepActuation"
              />
              <span class="qk-hint num">{{ t('perf.range', { max: fmtMm(qk.maxTravel.value, decimals) }) }}</span>
            </div>
          </div>
          <p v-if="lowAct" class="qk-warn">{{ t('perf.lowAct') }}</p>
        </Card>

        <!-- Rapid Trigger -->
        <Card :title="t('perf.rt')" class="qk-panel qk-panel--rt">
          <template #actions>
            <Switch
              :model-value="modeOn"
              :label="t('qk.enableRt')"
              :disabled="qk.ro.value || !qk.recsLength.value"
              @update:model-value="setRtEnabled"
            />
            <InfoTip :text="`${t('qk.rtDesc')} ${t('qk.rtTip')}`" />
          </template>
          <p class="qk-value">{{ modeMixed ? t('perf.modeMixed') : t('qk.enabledOn', { n: qk.rtCount.value }) }}</p>
          <div class="qk-row">
            <span class="qk-label">{{ t('qk.split') }}</span>
            <Switch :model-value="separate" :label="t('qk.split')" :disabled="qk.ro.value || !modeOn" @update:model-value="setSeparate" />
          </div>
          <div class="qk-field">
            <div class="qk-field__row">
              <span class="qk-label">{{ t('qk.pressSens') }}</span>
              <NumberField
                :model-value="qk.rtPress.value.value"
                :min="qk.minMm.value"
                :max="LIMITS.rtMax"
                :step="qk.stepMm.value"
                :fine-step="qk.stepMm.value"
                :decimals="editDecimals"
                :label="t('perf.rtPress')"
                :disabled="qk.ro.value || !modeOn"
                relative
                @update:model-value="setRt('rtPress', $event, false)"
                @step="stepRt('rtPress', $event)"
              />
            </div>
            <Slider
              :model-value="qk.rtPress.value.value ?? qk.rtPress.value.range[0]"
              :range="qk.rtPress.value.value === null ? qk.rtPress.value.range : null"
              :min="qk.minMm.value"
              :max="LIMITS.rtMax"
              :step="qk.stepMm.value"
              :fine-step="qk.stepMm.value"
              :page-step="0.1"
              :format="sliderText"
              :label="t('perf.rtPress')"
              :disabled="qk.ro.value || !modeOn"
              relative
              style="--sl-tone: var(--m-press)"
              @step="stepRt('rtPress', $event)"
              @update:model-value="setRt('rtPress', $event)"
              @commit="qk.announce(qk.ids.value.length)"
            />
          </div>
          <div v-if="separate" class="qk-field">
            <div class="qk-field__row">
              <span class="qk-label">{{ t('qk.releaseSens') }}</span>
              <NumberField
                :model-value="qk.rtRelease.value.value"
                :min="qk.minMm.value"
                :max="LIMITS.rtMax"
                :step="qk.stepMm.value"
                :fine-step="qk.stepMm.value"
                :decimals="editDecimals"
                :label="t('perf.rtRelease')"
                :disabled="qk.ro.value || !modeOn"
                relative
                @update:model-value="setRt('rtRelease', $event, false)"
                @step="stepRt('rtRelease', $event)"
              />
            </div>
            <Slider
              :model-value="qk.rtRelease.value.value ?? qk.rtRelease.value.range[0]"
              :range="qk.rtRelease.value.value === null ? qk.rtRelease.value.range : null"
              :min="qk.minMm.value"
              :max="LIMITS.rtMax"
              :step="qk.stepMm.value"
              :fine-step="qk.stepMm.value"
              :page-step="0.1"
              :format="sliderText"
              :label="t('perf.rtRelease')"
              :disabled="qk.ro.value || !modeOn"
              relative
              style="--sl-tone: var(--m-release)"
              @step="stepRt('rtRelease', $event)"
              @update:model-value="setRt('rtRelease', $event)"
              @commit="qk.announce(qk.ids.value.length)"
            />
          </div>
          <div v-if="modeOn && qk.intervalRt.value" class="qk-row qk-row--sub">
            <span class="qk-label">{{ t('perf.continuous') }}</span>
            <Switch :model-value="qk.continuous.value ?? false" :label="t('perf.continuous')" :disabled="qk.ro.value" @update:model-value="setContinuous" />
          </div>
          <p v-if="lowRt" class="qk-warn">{{ t('perf.lowRt') }}</p>
        </Card>

        <!-- Deadzones -->
        <Card :title="t('perf.deadzones')" class="qk-panel qk-panel--dead">
          <template #actions><InfoTip :text="`${t('qk.deadDesc')} ${t('qk.deadTip')}`" /></template>
          <div class="qk-field">
            <div class="qk-field__row">
              <span class="qk-label">{{ t('perf.deadTop') }}</span>
              <NumberField
                :model-value="qk.deadTop.value.value"
                :min="0"
                :max="LIMITS.deadMax"
                :step="qk.stepMm.value"
                :fine-step="qk.stepMm.value"
                :decimals="editDecimals"
                :label="t('perf.deadTop')"
                :disabled="qk.ro.value"
                relative
                @update:model-value="setDead('pressDeadStroke', $event, false)"
                @step="stepDead('pressDeadStroke', $event)"
              />
            </div>
            <Slider
              :model-value="qk.deadTop.value.value ?? qk.deadTop.value.range[0]"
              :range="qk.deadTop.value.value === null ? qk.deadTop.value.range : null"
              :min="0"
              :max="LIMITS.deadMax"
              :step="qk.stepMm.value"
              :fine-step="qk.stepMm.value"
              :page-step="0.1"
              :format="sliderText"
              :label="t('perf.deadTop')"
              :disabled="qk.ro.value"
              relative
              style="--sl-tone: var(--m-deadzone)"
              @step="stepDead('pressDeadStroke', $event)"
              @update:model-value="setDead('pressDeadStroke', $event)"
              @commit="qk.announce(qk.ids.value.length)"
            />
          </div>
          <div class="qk-field">
            <div class="qk-field__row">
              <span class="qk-label">{{ t('perf.deadBottom') }}</span>
              <NumberField
                :model-value="qk.deadBottom.value.value"
                :min="0"
                :max="LIMITS.deadMax"
                :step="qk.stepMm.value"
                :fine-step="qk.stepMm.value"
                :decimals="editDecimals"
                :label="t('perf.deadBottom')"
                :disabled="qk.ro.value"
                relative
                @update:model-value="setDead('releaseDeadStroke', $event, false)"
                @step="stepDead('releaseDeadStroke', $event)"
              />
            </div>
            <Slider
              :model-value="qk.deadBottom.value.value ?? qk.deadBottom.value.range[0]"
              :range="qk.deadBottom.value.value === null ? qk.deadBottom.value.range : null"
              :min="0"
              :max="LIMITS.deadMax"
              :step="qk.stepMm.value"
              :fine-step="qk.stepMm.value"
              :page-step="0.1"
              :format="sliderText"
              :label="t('perf.deadBottom')"
              :disabled="qk.ro.value"
              relative
              style="--sl-tone: var(--m-deadzone)"
              @step="stepDead('releaseDeadStroke', $event)"
              @update:model-value="setDead('releaseDeadStroke', $event)"
              @commit="qk.announce(qk.ids.value.length)"
            />
          </div>
        </Card>
      </div>

      <Card v-if="loaded && swCheckCount && !isGeneric" class="qkchk" aria-labelledby="qk-sw-check">
        <IconAlertTriangle class="qkchk__ico" :size="18" stroke-width="1.75" aria-hidden="true" />
        <div class="qkchk__body">
          <h2 id="qk-sw-check" class="qkchk__title">{{ t('ov.swCheck', { n: swCheckCount }) }}</h2>
          <p v-if="perf.lostKeys.length" class="qkchk__line qkchk__line--lost">
            <IconAlertOctagon :size="15" stroke-width="1.75" aria-hidden="true" />
            <span>{{ t('ov.swCheckLost', { n: perf.lostKeys.length }) }}</span>
          </p>
          <p v-if="perf.staleKeys.length" class="qkchk__line">
            <IconInfoCircle :size="15" stroke-width="1.75" aria-hidden="true" />
            <span>{{ t('ov.swCheckStale', { n: perf.staleKeys.length }) }}</span>
          </p>
        </div>
        <Button class="qkchk__go" size="sm" :to="SWITCH_TAB">
          {{ t('ov.swCheckGo') }}<IconArrowRight :size="15" stroke-width="1.75" aria-hidden="true" />
        </Button>
      </Card>

      <ul class="ovs" :aria-label="t('ov.stats')">
        <li>
          <StatTile :to="hasProfiles ? PROFILES : undefined" :icon="NavProfiles" :label="t('ov.statProfile')">
            <template #value>
              <span v-if="profilesUnknown" class="ovs__value ovs__value--wait">{{ t('mkb.common.unknown') }}</span>
              <span v-else class="ovs__value">
                <span class="ovs__n num" aria-hidden="true">{{ device.activeProfile + 1 }}</span>
                <span class="ovs__text" :title="device.activeProfileName">{{ device.activeProfileName }}</span>
              </span>
            </template>
            <template #sub>
              <span class="ovs__sub">{{ profilesUnknown ? t('mkb.common.unknown') : t('ov.profileOf', { n: device.activeProfile + 1, count: device.profileCount }) }}</span>
            </template>
          </StatTile>
        </li>
        <li>
          <StatTile :icon="NavActuation" :label="t('ov.statActuation')">
            <template #value>
              <span v-if="actValue" class="ovs__value num">{{ actValue }}</span>
              <span v-else class="ovs__value ovs__value--wait">—</span>
            </template>
            <template #sub>
              <span class="ovs__sub">{{ actValue ? actSub : (loaded || hasNoKeys) ? t('ov.notRead') : waitText }}</span>
            </template>
          </StatTile>
        </li>
        <li>
          <StatTile :icon="NavRapid" :label="t('ov.statRt')">
            <template #value>
              <span v-if="loaded" class="ovs__value num">
                <span aria-hidden="true">{{ t('ov.rtKeys', { n: rt, total }) }}</span>
                <span class="sr-only">{{ t('ov.rtBar', { n: rt, total }) }}</span>
              </span>
              <span v-else class="ovs__value ovs__value--wait">—</span>
            </template>
            <template #sub>
              <span v-if="loaded" class="ovs__bar" aria-hidden="true"><i :style="{ width: rtWidth }" /></span>
              <span v-else class="ovs__sub">{{ hasNoKeys ? t('ov.notRead') : waitText }}</span>
            </template>
          </StatTile>
        </li>
        <li v-if="!isGeneric">
          <StatTile :to="CALIBRATION" :icon="NavCalibration" :label="t('swp.tabCalibration')">
            <template #value>
              <span v-if="loaded" class="ovs__value">
                <IconAlertTriangle v-if="perf.needsCal.length" class="ovs__state ovs__state--warn" :size="20" stroke-width="2" aria-hidden="true" />
                <IconCircleCheck v-else class="ovs__state ovs__state--ok" :size="20" stroke-width="2" aria-hidden="true" />
                <span class="ovs__text">{{ perf.needsCal.length ? t('ov.calMissing', { n: perf.needsCal.length }) : t('ov.calAll', { n: total }) }}</span>
              </span>
              <span v-else class="ovs__value ovs__value--wait">—</span>
            </template>
            <template #sub>
              <span class="ovs__sub">{{ !loaded ? waitText : perf.needsCal.length ? t('ov.calMissingSub', { keys: uncalNames }) : t('ov.calAllSub') }}</span>
            </template>
          </StatTile>
        </li>
      </ul>

      <nav class="ovl" aria-labelledby="ov-links-title">
        <h2 id="ov-links-title" class="ovl__title">{{ t('ov.shortcuts') }}</h2>
        <ul class="ovl__grid">
          <li v-for="s in SHORTCUTS" :key="s.name">
            <RouterLink class="ovl__item" :to="s.to">
              <span class="ovl__tile" :style="{ '--f': s.tone }"><component :is="s.icon" :size="18" stroke-width="1.5" aria-hidden="true" /></span>
              <span class="ovl__text">
                <span class="ovl__name">{{ t(s.name) }}</span>
                <span class="ovl__desc">{{ t(s.desc) }}</span>
              </span>
            </RouterLink>
          </li>
        </ul>
      </nav>

      <section class="ovd" aria-labelledby="ov-dev">
        <h2 id="ov-dev" class="ovd__title">{{ t('ov.device') }}</h2>
        <dl class="ovd__list">
          <div><dt>{{ t('ov.model') }}</dt><dd data-ov="model">{{ device.displayName }}</dd></div>
          <div><dt>{{ t('device.firmware') }}</dt><dd class="num" data-ov="firmware">{{ device.info?.firmware ?? '—' }}</dd></div>
          <div><dt>{{ t('device.board') }}</dt><dd class="num">{{ boardText }}</dd></div>
          <div><dt>{{ t('ov.protocol') }}</dt><dd class="num">{{ protocolText }}</dd></div>
          <div><dt>{{ t('settings.pollingRate') }}</dt><dd class="num" data-ov="polling">{{ pollingText }}</dd></div>
          <div v-if="isGeneric" data-ov="features"><dt>{{ t('mkb.overview.features') }}</dt><dd>{{ featuresText }}</dd></div>
        </dl>
        <RouterLink class="ovd__more" to="/diagnostics">{{ t('page.diagnostics') }}<IconArrowRight :size="15" stroke-width="1.75" aria-hidden="true" /></RouterLink>
      </section>
      </div>
    </div>
  </PageLayout>
</template>

<style scoped>
.qk-page { height: 100%; min-height: 0; overflow: hidden; }
.qk-page :deep(.page__panels) { flex: 1; min-height: 0; }
.qk { display: flex; flex-direction: column; gap: var(--panel-gap); width: 100%; height: 100%; min-height: 0; overflow: hidden; container-type: inline-size; }
.qk__scroll { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: var(--panel-gap); padding-bottom: var(--s-8); scrollbar-gutter: stable; }
/* one board band for every keyboard tab; the workspace panels use the full page width (R2 3-up at desktop) */
.qk__board { max-width: var(--kb-max); margin: 0 auto; width: 100%; }
.qk__identity { display: flex; align-items: center; flex-wrap: wrap; gap: 2px var(--s-2); margin: 0 0 var(--s-2); font-size: var(--fs-label); color: var(--fg-2); }
.qk__identity--sr { position: absolute; }
.qk__dot { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--ok); box-shadow: 0 0 0 3px var(--ok-soft); margin-right: 2px; }

/* board band: the reference's centred full keyboard, then the one scope line */
.qk__board { display: flex; flex-direction: column; gap: 4px; align-items: center; }
.qk__board > .kb, .qk__board > div { width: 100%; }
.qk__scope { margin: 2px 0 0; text-align: center; font-size: var(--fs-label); font-weight: 700; letter-spacing: 0.02em; color: var(--acc); text-transform: uppercase; }
.qk__shows { margin: 2px 0 0; text-align: center; font-size: var(--fs-label); line-height: 20px; color: var(--fg-2); }
:root[data-wall] .qk__shows { background: var(--panel); border-radius: var(--r-control); box-shadow: 0 0 0 6px var(--panel); }

/* heading and actions (R2: title left, selection actions right) */
.qk__head { display: flex; align-items: flex-end; justify-content: space-between; flex-wrap: wrap; gap: var(--s-2) var(--s-4); }
.qk__title { margin: 0; font-size: var(--fs-hero); font-weight: 700; line-height: 1.2; color: var(--fg-1); }
.qk__sub { margin: 2px 0 0; font-size: var(--fs-label); color: var(--fg-3); }
.qk__actions { display: flex; flex-wrap: wrap; gap: var(--s-2); }
.qk__ro { display: flex; align-items: center; gap: 6px; margin: 0; font-size: var(--fs-label); color: var(--warn); }

/* three equal panels at desktop; two + one below at compact (R2 960 rule) */
.qk__panels { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--panel-gap); align-items: stretch; }
@container (max-width: 760px) {
  .qk__panels { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .qk__panels > :last-child:nth-child(3) { grid-column: 1 / -1; }
}
@container (max-width: 520px) {
  .qk__panels { grid-template-columns: 1fr; }
  .qk__panels > :last-child:nth-child(3) { grid-column: auto; }
}
.qk-panel { min-height: 360px; container-type: inline-size; container-name: quick-panel; }
@container (max-width: 900px) { .qk-panel { min-height: 316px; } }
.qk-act { display: flex; align-items: flex-start; gap: var(--s-4); }
.qk-act__readout { display: flex; flex-direction: column; gap: var(--s-2); min-width: 0; }
.qk-big { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px; font-size: var(--fs-section); font-weight: 700; color: var(--fg-1); }
.qk-mixed { color: var(--fg-2); white-space: nowrap; font-variant-numeric: tabular-nums; }
.qk-unit { white-space: nowrap; font-size: var(--fs-label); font-weight: 600; color: var(--fg-3); }
.qk-hint { overflow-wrap: anywhere; font-size: var(--fs-caption); color: var(--fg-3); }
.qk-value { margin: 0 0 var(--s-3); font-size: var(--fs-label); font-weight: 600; color: var(--fg-2); }
.qk-row { display: flex; align-items: center; justify-content: space-between; gap: var(--s-3); margin-top: var(--s-3); }
.qk-row--sub { margin-top: var(--s-4); }
.qk-field { display: flex; flex-direction: column; gap: 6px; margin-top: var(--s-4); }
.qk-panel :deep(.sw__label) { display: none; }
.qk-field__row { display: flex; align-items: center; justify-content: space-between; gap: var(--s-2); }
.qk-label { font-size: var(--fs-caption); font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; color: var(--fg-2); }
.qk-warn { margin: var(--s-3) 0 0; font-size: var(--fs-caption); line-height: 18px; color: var(--warn); }

/* The editor is 216px wide before its numeric alternative. Reflow inside each card
   rather than squeezing the field or clipping its buttons at desktop widths. */
@container quick-panel (max-width: 390px) {
  .qk-act { flex-direction: column; align-items: center; }
  .qk-act__readout { order: -1; width: 100%; }
  .qk-act :deep(.te) { height: 160px; padding-right: 8px; }
  .qk-act :deep(.te__switch) { height: 160px; width: 90px; }
  .qk-big { gap: 4px; }
  .qk-field__row { flex-wrap: wrap; }
  .qk-field__row :deep(.nf) { flex: 1 1 120px; }
}
.qk__unknown, .qk__unavailable { margin: 0; color: var(--warn); font-size: var(--fs-label); line-height: var(--lh-body); }

/* the existing Overview content below the controls */
.ovs { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--s-3); margin: 0; padding: 0; list-style: none; }
.ovs > li { display: flex; min-width: 0; }
.ovs__value { display: flex; align-items: center; gap: var(--s-2); min-width: 0; margin-top: 2px; font-size: var(--fs-section); font-weight: 650; line-height: 28px; color: var(--fg-1); white-space: nowrap; }
.ovs__text { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.ovs__value--wait { color: var(--fg-3); font-weight: 500; }
.ovs__n { flex: none; display: grid; place-items: center; width: 22px; height: 22px; border-radius: 6px; font-size: var(--fs-label); font-weight: 650; line-height: 1; background: var(--acc); color: var(--on-acc); }
.ovs__state { flex: none; }
.ovs__state--ok { color: var(--ok); }
.ovs__state--warn { color: var(--warn); }
.ovs__sub { min-height: 36px; font-size: var(--fs-label); line-height: 18px; color: var(--fg-3); }
.ovs__bar { display: block; height: 6px; margin: 7px 0 5px; border-radius: 3px; background: var(--bg-4); overflow: hidden; }
.ovs__bar > i { display: block; height: 100%; border-radius: 3px; background: var(--m-press); }
@container (max-width: 759.98px) { .ovs { grid-template-columns: repeat(2, minmax(0, 1fr)); } }

.qkchk {
  flex-direction: row; align-items: flex-start; flex-wrap: wrap; gap: var(--s-3); padding: var(--s-4);
  border-color: color-mix(in srgb, var(--warn) 40%, transparent);
  background: color-mix(in srgb, var(--warn) var(--soft-pct), var(--bg-2));
}
.qkchk__ico { flex: none; color: var(--warn); margin-top: 2px; }
.qkchk__body { flex: 1 1 240px; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.qkchk__title { margin: 0 0 2px; font-size: var(--fs-body); font-weight: 600; color: var(--fg-1); }
.qkchk__line { margin: 0; display: flex; align-items: flex-start; gap: 6px; font-size: var(--fs-label); line-height: 1.45; color: var(--fg-1); }
.qkchk__line > svg { flex: none; color: var(--fg-3); margin-top: 2px; }
.qkchk__line--lost > svg { color: var(--danger); }
.qkchk__go { flex: none; align-self: center; margin-left: auto; }
.qkchk__go :deep(.btn__label) { display: inline-flex; align-items: center; gap: 6px; }

.ovl { display: flex; flex-direction: column; gap: var(--s-3); }
.ovl__title { margin: 0; font-size: var(--fs-card); font-weight: 600; color: var(--fg-1); }
.ovl__grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); grid-auto-rows: 1fr; gap: var(--s-3); margin: 0; padding: 0; list-style: none; }
.ovl__grid > li { display: flex; min-width: 0; }
.ovl__item { flex: 1; display: flex; align-items: flex-start; gap: var(--s-3); min-width: 0; padding: var(--s-3) var(--s-4) var(--s-3) var(--s-3); background: var(--panel); border: 1px solid var(--line-1); border-radius: var(--r-card); color: inherit; text-decoration: none; transition: border-color var(--t-fast) var(--ease); }
.ovl__item:hover { border-color: var(--line-3); }
.ovl__tile { flex: none; display: grid; place-items: center; width: 32px; height: 32px; border-radius: 8px; background: color-mix(in srgb, var(--f) 16%, transparent); color: var(--f); }
.ovl__text { min-width: 0; display: flex; flex-direction: column; gap: 2px; padding-top: 1px; }
.ovl__name { font-size: var(--fs-body); font-weight: 600; color: var(--fg-1); }
.ovl__desc { font-size: var(--fs-label); line-height: 18px; color: var(--fg-3); }
@container (max-width: 759.98px) { .ovl__grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }

.ovd { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--s-2) var(--s-5); padding-top: var(--s-4); border-top: 1px solid var(--line-1); font-size: var(--fs-label); }
.ovd__title { margin: 0; font-size: var(--fs-label); font-weight: 600; color: var(--fg-2); }
.ovd__list { display: flex; flex-wrap: wrap; gap: 4px var(--s-5); margin: 0; }
.ovd__list > div { display: inline-flex; gap: 6px; }
.ovd__list dt { color: var(--fg-3); }
.ovd__list dd { margin: 0; color: var(--fg-1); }
.ovd__more { display: inline-flex; align-items: center; gap: 4px; margin-left: auto; font-weight: 500; border-radius: 4px; }
.ovd__more:hover { text-decoration: underline; text-underline-offset: 3px; }

@media (max-width: 899px) {
  .shell--generic .qk__head { align-items: flex-start; }
}
</style>
