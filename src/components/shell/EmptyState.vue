<script setup lang="ts">
import type { Component } from 'vue';
import { t } from '../../i18n/vi';

withDefaults(defineProps<{ icon: Component; title?: string; body?: string }>(), {});
</script>

<template>
  <div class="empty">
    <div class="empty__icon">
      <component :is="icon" :size="28" stroke-width="1.5" aria-hidden="true" />
    </div>
    <h2 class="empty__title">{{ title ?? t('page.wip') }}</h2>
    <p class="empty__body">{{ body ?? t('page.wipBody') }}</p>
    <slot />
  </div>
</template>

<style scoped>
.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: var(--s-3);
  padding: var(--s-6) var(--s-4);
  border: 1px solid var(--line-1);
  border-radius: var(--r-panel);
  background: var(--panel);
}
.empty__icon {
  display: grid;
  place-items: center;
  width: 56px;
  height: 56px;
  border-radius: var(--r-panel);
  background: var(--panel);
  border: 1px solid var(--line-2);
  color: var(--fg-3);
  margin-bottom: var(--s-2);
}
.empty__title { font-size: var(--fs-section); color: var(--text); font-weight: var(--weight-heading); }
.empty__body { max-width: 420px; color: var(--fg-2); }
</style>
