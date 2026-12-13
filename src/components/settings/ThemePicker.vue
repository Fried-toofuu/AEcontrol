<script setup lang="ts">
// Appearance picker: one large live preview plus a compact theme list. App preference only, never touches the device.
import { computed } from 'vue';
import { IconCheck } from '@tabler/icons-vue';
import { resolvedTheme, setTheme, themeChoice, THEMES, type ThemeChoice, type ThemeId } from '../../theme';
import { accentState, accentVarsFor } from '../../accentCache';
import { t, type MessageKey } from '../../i18n/vi';

const CHOICES: readonly ThemeChoice[] = ['auto', ...THEMES];
// 'indigo-light' -> message key 'indigoLight'
const key = (c: ThemeChoice) => c.replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());
const name = (c: ThemeChoice) => t(`theme.${key(c)}` as MessageKey);
const desc = (c: ThemeChoice) => t(`theme.${key(c)}Desc` as MessageKey);
// Each scene declares its theme's own --acc (data-theme), so a custom accent is set on every scene too: the preview
// shows the colour the app would apply on that theme (DESIGN J §3.2). Auto uses its two resolved halves.
const sceneVars = (id: ThemeId) => accentVarsFor(id, accentState.value) ?? undefined;
// Auto shows the theme it resolves to right now; the Auto row's swatch still shows both halves.
const scenes = computed<{ id: ThemeId }[]>(() => [{
  id: themeChoice.value === 'auto' ? resolvedTheme.value : themeChoice.value,
}]);
const activeName = computed(() => name(themeChoice.value));
const activeDesc = computed(() => desc(themeChoice.value));
// A tiny keyboard: relative key widths per row (the last row ends in a spacebar).
const KEY_ROWS = [
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 4],
];

function onKey(e: KeyboardEvent) {
  const i = CHOICES.indexOf(themeChoice.value);
  let next: number;
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % CHOICES.length;
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (i - 1 + CHOICES.length) % CHOICES.length;
  else if (e.key === 'Home') next = 0;
  else if (e.key === 'End') next = CHOICES.length - 1;
  else return;
  e.preventDefault();
  setTheme(CHOICES[next]);
  const rows = (e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[role="radio"]');
  rows[next]?.focus();
}
</script>

<template>
  <div class="tp-wrap">
  <div class="tp" role="radiogroup" :aria-label="t('settings.appearance')" @keydown="onKey">
    <div class="tp__preview" aria-hidden="true">
      <div class="tp__stage">
        <div v-for="s in scenes" :key="s.id" class="tp__scene" :data-theme="s.id" :style="sceneVars(s.id)">
          <aside class="tp__m-rail">
            <span class="tp__m-logo" />
            <span class="tp__m-rbtn tp__m-rbtn--on" />
            <span class="tp__m-rbtn" />
            <span class="tp__m-rbtn" />
            <span class="tp__m-rbtn" />
          </aside>
          <div class="tp__m-main">
            <div class="tp__m-top">
              <span class="tp__m-profile"><i /><b /></span>
              <span class="tp__m-cta" />
            </div>
            <div class="tp__m-board">
              <span v-for="(row, ri) in KEY_ROWS" :key="ri" class="tp__m-row">
                <i
                  v-for="(grow, ki) in row"
                  :key="ki"
                  class="tp__m-key"
                  :class="{ 'tp__m-key--sel': ri === 1 && ki === 2 }"
                  :style="{ flexGrow: grow }"
                />
              </span>
            </div>
            <div class="tp__m-cards">
              <div class="tp__m-card">
                <span class="tp__m-line" />
                <span class="tp__m-slider"><i /></span>
              </div>
              <div class="tp__m-card">
                <span class="tp__m-line tp__m-line--short" />
                <span class="tp__m-toggle"><i /></span>
                <span class="tp__m-line" />
              </div>
            </div>
            <div class="tp__m-stats">
              <span v-for="n in 4" :key="n" class="tp__m-stat"><i /><b /></span>
            </div>
          </div>
        </div>
      </div>
      <div class="tp__caption">
        <span class="tp__caption-name">{{ activeName }}</span>
        <span class="tp__caption-desc">{{ activeDesc }}</span>
        <span v-if="themeChoice === 'auto'" class="tp__caption-tag">{{ name(resolvedTheme) }}</span>
      </div>
    </div>

    <div class="tp__list">
      <button
        v-for="c in CHOICES"
        :key="c"
        type="button"
        role="radio"
        class="tp__row"
        :class="{ 'tp__row--on': themeChoice === c, 'tp__row--auto': c === 'auto' }"
        :aria-checked="themeChoice === c"
        :aria-label="`${name(c)} — ${desc(c)}`"
        :title="desc(c)"
        :tabindex="themeChoice === c ? 0 : -1"
        @click="setTheme(c)"
      >
        <span class="tp__sw" aria-hidden="true">
          <template v-if="c === 'auto'">
            <span class="tp__sw-half" data-theme="graphite" :style="sceneVars('graphite')"><i /><i /></span>
            <span class="tp__sw-half" data-theme="light" :style="sceneVars('light')"><i /><i /></span>
          </template>
          <span v-else class="tp__sw-one" :data-theme="c" :style="sceneVars(c as ThemeId)">
            <i class="tp__sw-bar" /><i class="tp__sw-bar" /><i class="tp__sw-acc" />
          </span>
        </span>
        <span class="tp__copy">
          <span class="tp__name">{{ name(c) }}</span>
          <span class="tp__desc">{{ desc(c) }}</span>
        </span>
        <span v-if="themeChoice === c" class="tp__check"><IconCheck :size="11" :stroke-width="2.6" /></span>
      </button>
    </div>
  </div>
  </div>
</template>

<style scoped>
.tp {
  display: grid;
  grid-template-columns: minmax(0, 1.12fr) minmax(300px, 0.88fr);
  gap: var(--s-4);
  align-items: stretch;
}
.tp__preview {
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
  border: 1px solid var(--line-1);
  border-radius: var(--r-card);
  background: var(--bg-1);
}
.tp__stage { position: relative; display: flex; flex: 1; min-height: 330px; }
.tp__scene {
  position: relative;
  display: flex;
  flex: 1 1 0;
  min-width: 0;
  background: var(--bg-0);
  border-right: 1px solid var(--line-1);
}
.tp__scene:last-child { border-right: 0; }

/* Mini app preview */
.tp__m-rail {
  flex: none;
  width: 34px;
  padding: 9px 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  background: var(--bg-1);
  border-right: 1px solid var(--line-1);
}
.tp__m-logo { width: 14px; height: 14px; border-radius: 5px; background: var(--acc); margin-bottom: 5px; }
.tp__m-rbtn { width: 14px; height: 14px; border-radius: 4px; background: var(--fg-4); opacity: 0.5; }
.tp__m-rbtn--on { background: var(--acc); opacity: 1; }
.tp__m-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px; padding: 10px 12px; }
.tp__m-top { display: flex; align-items: center; gap: 6px; }
.tp__m-profile {
  display: flex; align-items: center; gap: 4px; padding: 4px 6px;
  border-radius: 6px; background: var(--bg-2);
}
.tp__m-profile i { width: 12px; height: 12px; border-radius: 50%; background: var(--acc); }
.tp__m-profile b { width: 32px; height: 4px; border-radius: 2px; background: var(--fg-3); opacity: 0.6; }
.tp__m-cta { margin-left: auto; width: 44px; height: 14px; border-radius: 5px; background: var(--acc); }
.tp__m-board {
  flex: 1 1 auto;
  min-height: 0;
  max-height: 150px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 3px;
  padding: 6px;
  border-radius: 8px;
  border: 1px solid var(--line-1);
  background: var(--panel);
}
.tp__m-row { display: flex; flex: 1 1 0; gap: 3px; min-height: 0; }
.tp__m-key {
  flex: 1 1 0;
  border-radius: 3px;
  background: linear-gradient(180deg, var(--cap-top), var(--cap-bottom));
  box-shadow: inset 0 -1px 0 var(--cap-skirt);
}
.tp__m-key--sel { background: var(--sel-fill); box-shadow: inset 0 0 0 1px var(--acc); }
.tp__m-cards { display: flex; gap: 6px; }
.tp__m-card {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 7px;
  border-radius: 7px;
  border: 1px solid var(--line-1);
  background: var(--panel);
}
.tp__m-line { display: block; width: 80%; height: 4px; border-radius: 2px; background: var(--fg-3); opacity: 0.55; }
.tp__m-line--short { width: 55%; }
.tp__m-slider { display: block; height: 4px; border-radius: 2px; background: var(--bg-3); }
.tp__m-slider i { display: block; width: 55%; height: 100%; border-radius: 2px; background: var(--acc); }
.tp__m-toggle { display: block; width: 20px; height: 10px; border-radius: 5px; background: var(--acc); }
.tp__m-toggle i { display: block; width: 7px; height: 7px; margin: 1.5px 0 0 11px; border-radius: 50%; background: var(--on-acc); }
.tp__m-stats { display: flex; flex: none; gap: 6px; }
.tp__m-stat {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 5px;
  height: 34px;
  padding: 6px;
  border-radius: 7px;
  border: 1px solid var(--line-1);
  background: var(--panel);
}
.tp__m-stat i { flex: none; width: 12px; height: 12px; border-radius: 4px; background: var(--acc-soft); }
.tp__m-stat b { flex: 1; height: 4px; border-radius: 2px; background: var(--fg-3); opacity: 0.5; }

.tp__caption {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 2px 10px;
  padding: 10px 14px;
  border-top: 1px solid var(--line-1);
  background: var(--panel);
}
.tp__caption-name { font-size: var(--fs-label); font-weight: 700; color: var(--fg-1); }
.tp__caption-desc { font-size: var(--fs-caption); color: var(--fg-3); }
.tp__caption-tag {
  margin-left: auto;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--acc-soft);
  color: var(--acc);
  font-size: var(--fs-caption);
  font-weight: 600;
}

/* Theme list */
.tp__list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  align-content: start;
  min-width: 0;
}
.tp__row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  min-height: 48px;
  padding: 6px 9px;
  border: 1px solid var(--line-1);
  border-radius: 10px;
  background: var(--bg-1);
  color: var(--fg-1);
  text-align: left;
  cursor: pointer;
  transition: background var(--t-fast) var(--ease), border-color var(--t-fast) var(--ease);
}
.tp__row:hover { background: var(--bg-2); }
.tp__row--on {
  border-color: var(--acc-line);
  background: var(--sel-bg);
  box-shadow: inset 0 0 0 1px var(--acc-line);
}
.tp__row--auto { grid-column: 1 / -1; }
.tp__row:focus-visible { outline: none; box-shadow: var(--focus-ring); }
.tp__sw {
  position: relative;
  flex: none;
  display: flex;
  width: 38px;
  height: 26px;
  border-radius: 7px;
  overflow: hidden;
  border: 1px solid var(--line-2);
  background: var(--bg-0);
}
.tp__sw-one { flex: 1; display: flex; align-items: flex-end; gap: 2px; padding: 4px; background: var(--bg-0); }
.tp__sw-bar { display: block; width: 4px; height: 100%; border-radius: 2px; background: var(--bg-2); }
.tp__sw-bar:nth-child(2) { background: var(--bg-3); }
.tp__sw-acc { flex: 1; height: 100%; border-radius: 2px; background: var(--acc); }
.tp__sw-half { flex: 1; display: flex; align-items: flex-end; gap: 2px; padding: 4px; background: var(--bg-0); }
.tp__sw-half + .tp__sw-half { border-left: 1px solid var(--line-2); }
.tp__sw-half i:first-child { flex: 1; height: 100%; border-radius: 2px; background: var(--bg-2); }
.tp__sw-half i:last-child { width: 4px; height: 100%; border-radius: 2px; background: var(--acc); }
.tp__check {
  position: absolute;
  top: 5px;
  right: 5px;
  display: grid;
  place-items: center;
  width: 15px;
  height: 15px;
  border-radius: 50%;
  border: 2px solid var(--bg-1);
  background: var(--acc);
  color: var(--on-acc);
}
.tp__row--on .tp__copy { padding-right: 13px; }
.tp__copy { display: flex; flex-direction: column; min-width: 0; gap: 1px; }
.tp__name { font-size: var(--fs-label); font-weight: 600; color: var(--fg-1); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tp__desc { display: none; font-size: var(--fs-caption); color: var(--fg-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tp__row--auto .tp__desc { display: block; }

.tp-wrap { container-type: inline-size; }
@container (max-width: 680px) {
  .tp { grid-template-columns: 1fr; }
  .tp__stage { min-height: 250px; }
}
@container (max-width: 460px) {
  .tp__stage { min-height: 220px; }
  .tp__m-rail { width: 28px; }
  .tp__m-main { padding: 8px; }
}
</style>
