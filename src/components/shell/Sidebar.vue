<script setup lang="ts">
import { RouterLink, useRoute, useRouter } from 'vue-router';
import type { RouteLocationRaw } from 'vue-router';
import { IconActivity, IconAdjustmentsHorizontal, IconBolt, IconBulb, IconChevronLeft, IconDeviceGamepad2, IconHelp, IconKeyboard, IconListDetails, IconSettings, IconStack2, IconTarget, IconCursorText, IconStethoscope, IconCpu } from '@tabler/icons-vue';
import type { Component } from 'vue';
import DeviceCard from './DeviceCard.vue';
import ProfileSelect from './ProfileSelect.vue';
import SidebarFooter from './SidebarFooter.vue';
import { computed, inject, nextTick, ref } from 'vue';
import { NAV } from '../../router';
import type { NavItem } from '../../router';
import { useDeviceStore } from '../../stores/device';
import { useFirmwareStore } from '../../stores/firmware';
import { t } from '../../i18n/vi';
import { foundationText as ft } from '../../i18n/foundation';
import { navigateTravel, TRAVEL_VIEW, type TravelMetric } from '../performance/travel-view';

defineProps<{ referenceNavigation?: boolean }>();
const compact = defineModel<boolean>('compact', { default: false });
const rail = ref<HTMLElement | null>(null);
const route = useRoute();
const router = useRouter();
const metric = inject(TRAVEL_VIEW, ref<TravelMetric>('actuation'));
const device = useDeviceStore();
const firmware = useFirmwareStore();
const isGeneric = computed(() => device.support === 'generic');
/** A labs page (Firmware) only while its switch is on, or while it runs (rescue mode with the switch off). Gamepad is hidden on generic (DESIGN MKB §9.2). */
const groups = computed(() => NAV.map((g) => ({
  ...g,
  items: g.items.filter((it) => (!it.labs || firmware.enabled || firmware.active) && !(isGeneric.value && it.path === '/gamepad')),
})));
/** Locked to the firmware page while it runs (DESIGN FW §3.4); otherwise every page needs a keyboard. */
const off = (it: NavItem): boolean => (firmware.active ? it.path !== '/firmware' : !device.connected);

type Destination = { id: string; label: string; path: string; tab?: string; metric?: TravelMetric; icon: Component };
const section = computed(() => route.path === '/diagnostics' ? 'help'
  : route.path === '/settings' || route.path === '/firmware' || (route.path === '/performance' && route.query.tab === 'switch') ? 'settings' : 'keyboard');
const destinations = computed<Destination[]>(() => {
  if (section.value === 'help') return [{ id: 'diagnostics', label: t('page.diagnostics'), path: '/diagnostics', icon: IconStethoscope }];
  if (section.value === 'settings') return [
    { id: 'settings', label: ft('general'), path: '/settings', icon: IconSettings },
    { id: 'switch', label: ft('switches'), path: '/performance', tab: 'switch', icon: IconAdjustmentsHorizontal },
    ...(firmware.enabled || firmware.active ? [{ id: 'firmware', label: t('page.firmware'), path: '/firmware', icon: IconCpu }] : []),
  ];
  return [
    { id: 'quick', label: ft('quick'), path: '/overview', icon: IconAdjustmentsHorizontal },
    { id: 'profiles', label: ft('profiles'), path: '/profiles', icon: IconStack2 },
    { id: 'actuation', label: ft('actuation'), path: '/performance', tab: 'travel', metric: 'actuation', icon: IconTarget },
    { id: 'rapid', label: ft('rapid'), path: '/performance', tab: 'travel', metric: 'rt', icon: IconActivity },
    { id: 'rgb', label: ft('rgb'), path: '/lighting', icon: IconBulb },
    { id: 'remap', label: ft('remap'), path: '/keymap', icon: IconKeyboard },
    { id: 'advanced', label: ft('advanced'), path: '/performance', tab: 'advanced', icon: IconBolt },
    ...(!isGeneric.value ? [{ id: 'gamepad', label: t('page.gamepad'), path: '/gamepad', icon: IconDeviceGamepad2 }] : []),
  ];
});
const tools = computed<Destination[]>(() => section.value === 'keyboard' ? [
  ...(!isGeneric.value ? [{ id: 'calibration', label: t('page.calibration'), path: '/performance', tab: 'calibration', icon: IconTarget }] : []),
  { id: 'test', label: t('ptab.test'), path: '/performance', tab: 'test', icon: IconActivity },
  { id: 'macro', label: t('page.macro'), path: '/macro', icon: IconListDetails },
  { id: 'typing', label: t('page.typing'), path: '/typing', icon: IconCursorText },
] : []);
const primary = computed(() => [
  { id: 'keyboard', label: ft('keyboard'), path: '/overview', icon: IconKeyboard },
  { id: 'settings', label: ft('settings'), path: '/settings', icon: IconSettings },
  { id: 'help', label: ft('help'), path: '/diagnostics', icon: IconHelp },
]);
const blocked = (it: { path: string }) => firmware.active ? it.path !== '/firmware' : !device.connected;
const target = (it: Destination): RouteLocationRaw => ({
  path: it.path,
  query: it.tab ? { ...(route.path === it.path ? route.query : {}), tab: it.tab } : {},
  hash: route.path === it.path ? route.hash : '',
});
const current = (it: Destination) => route.path === it.path && (!it.tab || route.query.tab === it.tab)
  && (!it.metric || (it.metric === 'rt' ? metric.value === 'rt' : metric.value !== 'rt'));

async function openDestination(event: MouseEvent, it: Destination): Promise<void> {
  if (blocked(it)) { event.preventDefault(); return; }
  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  await navigateTravel(router, target(it), it.metric ? { metric: it.metric, view: metric } : undefined);
}

async function toggleContext(): Promise<void> {
  compact.value = !compact.value;
  await nextTick();
  // At narrow widths the contextual collapse button disappears with its panel.
  if (compact.value && typeof window.matchMedia === 'function' && !window.matchMedia('(min-width: 700px)').matches) {
    rail.value?.querySelector<HTMLButtonElement>('[data-rail-toggle]')?.focus();
  }
}
</script>

<template>
  <aside class="side" :class="{ 'side--compact': compact, 'side--reference': referenceNavigation }">
    <template v-if="referenceNavigation">
      <div ref="rail" class="side__rail">
        <span class="side__brand" role="img" aria-label="AEcontrol">AE</span>
        <nav class="side__primary" data-shellnav :aria-label="t('nav.groupDevice')">
          <RouterLink v-for="item in primary" :key="item.id" :to="item.path"
            class="side__primary-link" :class="{ 'side__primary-link--on': section === item.id }"
            :aria-label="item.label" :title="item.label" :aria-current="section === item.id ? 'true' : undefined"
            :aria-disabled="blocked(item) || undefined" :tabindex="blocked(item) ? -1 : 0"
            @click="blocked(item) && $event.preventDefault()">
            <component :is="item.icon" :size="24" stroke-width="1.6" aria-hidden="true" />
            <span>{{ item.label }}</span>
          </RouterLink>
        </nav>
        <SidebarFooter v-model:compact="compact" rail />
      </div>
      <section id="keyboard-context" class="side__context" :aria-label="ft(section)">
        <div class="side__context-head">
          <span>{{ ft(section) }}</span>
          <button type="button" :aria-label="compact ? t('nav.expand') : t('nav.collapse')" :title="compact ? t('nav.expand') : t('nav.collapse')"
            :aria-expanded="!compact" aria-controls="keyboard-context" @click="toggleContext">
            <IconChevronLeft :size="18" aria-hidden="true" />
          </button>
        </div>
        <DeviceCard :compact="compact" disclosure />
        <nav class="side__destinations" data-shellnav :aria-label="t('nav.configure')">
          <template v-for="item in destinations" :key="item.id">
          <span v-if="section === 'keyboard' && item.id === 'quick'" class="side__section-label">{{ t('page.profiles') }}</span>
          <span v-if="section === 'keyboard' && item.id === 'actuation'" class="side__section-label side__section-label--second">{{ t('nav.configure') }}</span>
          <RouterLink v-slot="{ href }" :to="target(item)" custom>
            <a :href="href" class="side__destination" :class="{ 'side__destination--on': current(item) }"
              :data-destination="item.id" :aria-current="current(item) ? 'page' : undefined"
              :aria-label="item.label" :title="compact ? item.label : undefined"
              :aria-disabled="blocked(item) || undefined" :tabindex="blocked(item) ? -1 : 0" @click="openDestination($event, item)">
              <component :is="item.icon" :size="20" stroke-width="1.6" aria-hidden="true" /><span>{{ item.label }}</span>
            </a>
          </RouterLink>
          </template>
          <details v-if="tools.length" class="side__tools" :open="tools.some(current) || undefined">
            <summary :title="compact ? ft('tools') : undefined"><span>{{ ft('tools') }}</span></summary>
            <RouterLink v-for="item in tools" :key="item.id" v-slot="{ href }" :to="target(item)" custom>
              <a :href="href" class="side__destination" :class="{ 'side__destination--on': current(item) }"
                :data-destination="item.id" :aria-label="item.label" :title="compact ? item.label : undefined"
                :aria-current="current(item) ? 'page' : undefined" :aria-disabled="blocked(item) || undefined"
                :tabindex="blocked(item) ? -1 : 0" @click="openDestination($event, item)">
                <component :is="item.icon" :size="20" stroke-width="1.6" aria-hidden="true" /><span>{{ item.label }}</span>
              </a>
            </RouterLink>
          </details>
        </nav>
        <span class="side__identity">AEcontrol</span>
      </section>
    </template>
    <template v-else>
    <DeviceCard :compact="compact" />
    <ProfileSelect v-if="device.connected && (device.profileNames.length || (isGeneric && device.unknown.profiles))" :compact="compact" />
    <nav class="side__nav" data-shellnav :aria-label="t('nav.configure')">
      <div v-for="g in groups" :key="g.group" class="side__group">
        <div class="micro side__label">{{ t(g.group) }}</div>
        <RouterLink
          v-for="it in g.items"
          :key="it.path"
          :to="it.path"
          class="side__link"
          active-class="side__link--on"
          :class="{ 'side__link--locked': firmware.active && off(it) }"
          :tabindex="off(it) ? -1 : 0"
          :aria-disabled="off(it) || undefined"
          :title="compact ? t(it.title) : undefined"
          :style="{ '--f': it.tone }"
        >
          <span class="tile"><component :is="it.icon" :size="18" stroke-width="1.5" aria-hidden="true" /></span>
          <span>{{ t(it.title) }}</span>
        </RouterLink>
      </div>
    </nav>
    <SidebarFooter v-model:compact="compact" />
    </template>
  </aside>
</template>

<style scoped>
.side {
  display: flex;
  flex-direction: column;
  gap: var(--s-5);
  width: var(--sidebar-w);
  padding: var(--s-3);
  background: var(--bg-1);
  border-right: 1px solid var(--line-1);
  overflow-y: auto;
}
.side--compact {
  width: var(--rail-w);
  padding: var(--s-3) 8px;
  gap: var(--s-3);
  overflow-x: hidden;
}
.side__nav { display: flex; flex-direction: column; gap: var(--s-4); }
.side--compact .side__nav { gap: var(--s-2); }
.side__group { display: flex; flex-direction: column; gap: 2px; }
.side__label { padding: 0 8px 6px; }
.side--compact .side__label {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
.side--compact .side__group + .side__group {
  border-top: 1px solid var(--line-1);
  padding-top: var(--s-2);
}
.side__link {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 34px;
  padding: 0 8px;
  border-radius: var(--r-control);
  color: var(--fg-2);
  font-weight: 500;
  transition: background var(--t-fast) var(--ease), color var(--t-fast) var(--ease);
}
.side--compact .side__link {
  justify-content: center;
  padding: 0;
  height: 36px;
}
.side--compact .side__link > span:not(.tile) {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
.tile {
  display: grid;
  place-items: center;
  flex: none;
  width: 26px;
  height: 26px;
  border-radius: 7px;
  background: color-mix(in srgb, var(--f) 16%, transparent);
  color: var(--f);
}
.side__link:hover { background: var(--bg-2); color: var(--fg-1); }
.side__link--on { background: var(--sel-bg); color: var(--fg-1); font-weight: 600; }
.side__link--on .tile { background: color-mix(in srgb, var(--acc) 16%, transparent); color: var(--acc); }
.side__link[aria-disabled='true'] { opacity: 0.4; pointer-events: none; }
.side__link--locked[aria-disabled='true'] { opacity: 0.45; }

/* The opt-in shell preserves the standalone component's existing NAV contract. */
.side--reference {
  flex: none; width: 80px; padding: 0; gap: 0; flex-direction: row;
  background: transparent; border: 0; overflow: visible; position: relative; z-index: 20;
}
.side__rail { width: 80px; flex: none; display: flex; flex-direction: column; align-items: center; gap: 24px; padding: 20px 8px 12px; background: var(--rail-bg, var(--bg-1)); }
.side__brand { display: grid; place-items: center; width: 48px; height: 40px; font-size: 20px; font-weight: 800; letter-spacing: -1px; color: var(--acc); }
.side__primary { display: flex; flex-direction: column; align-items: center; gap: 12px; width: 100%; }
.side__primary-link { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; width: 64px; height: 48px; border-radius: var(--r-control); color: var(--fg-2); font-size: 12px; line-height: 16px; transition: background-color var(--t-med) ease-out, color var(--t-med) ease-out; }
.side__primary-link svg { width: 20px; height: 20px; }
.side__primary-link:hover { background: var(--subtle-surface); color: var(--text); }
.side__primary-link--on { color: var(--acc); background: var(--control-surface); }
:global(:root[data-theme='light'] .side__primary-link--on > span),
:global(:root[data-theme='indigo-light'] .side__primary-link--on > span) { color: var(--text); }
.side__primary-link[aria-disabled='true'], .side__destination[aria-disabled='true'] { opacity: 0.4; cursor: not-allowed; }
.side__context { position: absolute; left: 80px; top: 16px; bottom: 16px; width: 264px; padding: 16px; display: flex; flex-direction: column; gap: 16px; border-radius: var(--r-card); background: var(--panel); box-shadow: var(--shadow-pop); }
.side--compact .side__context { display: none; width: 64px; padding: 16px 8px; }
.side__context-head { display: flex; align-items: center; justify-content: space-between; min-height: 32px; font-size: 16px; line-height: 19.2px; font-weight: 700; }
.side__context-head button { display: grid; place-items: center; flex: none; width: 28px; height: 32px; padding: 0; border: 0; border-radius: var(--r-control); background: transparent; color: var(--fg-2); }
.side__context-head button:hover { background: var(--hover-bg, var(--bg-2)); }
.side--compact .side__context-head { justify-content: center; }
.side--compact .side__context-head > span { display: none; }
.side--compact .side__context-head svg { transform: rotate(180deg); }
.side__destinations { display: flex; flex-direction: column; gap: 8px; min-height: 0; overflow-y: auto; margin: 4px -4px 0; padding: 4px; }
.side__section-label { margin: 6px 16px; font-size: 12px; line-height: 18px; color: var(--fg-2); }
.side__section-label--second { margin-top: 22px; }
.side--compact .side__section-label { display: none; }
.side__destination { display: flex; align-items: center; flex: none; gap: 14px; min-height: 40px; padding: 8px 14px; border-radius: 8px; color: var(--fg-2); font-size: 15px; line-height: 22px; font-weight: 500; transition: background-color var(--t-med) ease-out, color var(--t-med) ease-out; }
.side__destination svg { flex: none; }
.side__destination:hover { background: var(--subtle-surface); color: var(--text); }
.side__destination--on { background: var(--control-surface); color: var(--text); font-weight: 600; }
.side__destination--on svg { color: var(--acc); }
.side__destination[aria-current='page'] { box-shadow: inset 3px 0 0 var(--acc); }
.side__tools { margin-top: 8px; border-top: 1px solid var(--line-1); padding-top: 8px; }
.side__tools summary { padding: 8px; color: var(--fg-3); font-size: 14px; cursor: pointer; }
.side--compact .side__destination { justify-content: center; padding: 8px 0; }
.side--compact .side__destination > span, .side--compact .side__tools summary > span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; }
.side--compact .side__tools summary { text-align: center; }
.side__identity { margin-top: auto; padding-top: 8px; font-size: 12px; color: var(--fg-3); }
.side--compact .side__identity { font-size: 9px; text-align: center; }
@media (min-width: 700px) {
  .side--reference { width: 360px; }
  .side--reference.side--compact { width: 160px; }
  .side__context { position: static; flex: 1; margin: 16px 0 16px 16px; box-shadow: none; }
  .side--compact .side__context { display: flex; }
}
</style>
