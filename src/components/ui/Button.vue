<script setup lang="ts">
import type { Component } from 'vue';
import { RouterLink } from 'vue-router';
import type { RouteLocationRaw } from 'vue-router';

withDefaults(defineProps<{
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  icon?: Component;
  loading?: boolean;
  disabled?: boolean;
  block?: boolean;
  type?: 'button' | 'submit';
  /** A button that navigates: rendered as a link (<RouterLink>, opens in a new tab with a middle click) with the same
   *  look. A link has no type, disabled or busy state. */
  to?: RouteLocationRaw;
  /** A link to another site with the same look: a new tab, no opener, no referrer. The slot should say it opens a tab. */
  href?: string;
}>(), { variant: 'secondary', size: 'md', type: 'button' });
</script>

<template>
  <RouterLink v-if="to" :to="to" class="btn" :class="[`btn--${variant}`, `btn--${size}`, { 'btn--block': block }]">
    <component :is="icon" v-if="icon" class="btn__icon" :size="size === 'sm' ? 15 : 17" stroke-width="1.5" aria-hidden="true" />
    <span v-if="$slots.default" class="btn__label"><slot /></span>
  </RouterLink>
  <a
    v-else-if="href"
    :href="href"
    target="_blank"
    rel="noopener noreferrer"
    referrerpolicy="no-referrer"
    class="btn"
    :class="[`btn--${variant}`, `btn--${size}`, { 'btn--block': block }]"
  >
    <component :is="icon" v-if="icon" class="btn__icon" :size="size === 'sm' ? 15 : 17" stroke-width="1.5" aria-hidden="true" />
    <span v-if="$slots.default" class="btn__label"><slot /></span>
  </a>
  <button
    v-else
    :type="type"
    class="btn"
    :class="[`btn--${variant}`, `btn--${size}`, { 'btn--block': block }]"
    :disabled="disabled || loading"
    :aria-busy="loading || undefined"
  >
    <span v-if="loading" class="spinner" aria-hidden="true" />
    <component :is="icon" v-else-if="icon" class="btn__icon" :size="size === 'sm' ? 15 : 17" stroke-width="1.5" aria-hidden="true" />
    <span v-if="$slots.default" class="btn__label"><slot /></span>
  </button>
</template>

<style scoped>
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--s-2);
  border: 1px solid transparent;
  border-radius: var(--r-control);
  font-weight: var(--weight-control);
  white-space: nowrap;
  user-select: none;
  transition: background var(--t-med) var(--ease), border-color var(--t-med) var(--ease),
    color var(--t-med) var(--ease), transform var(--t-fast) var(--ease);
}
.btn:active:not(:disabled) { transform: translateY(1px); }
.btn:disabled { opacity: 0.45; cursor: not-allowed; }
.btn--block { width: 100%; }

.btn--sm { height: var(--control-h); padding: 0 var(--control-pad); font-size: var(--fs-label); }
.btn--md { height: var(--control-h); padding: 0 var(--control-pad); font-size: var(--fs-label); }
.btn--lg { height: var(--control-lg-h); padding: 0 var(--s-5); font-size: var(--fs-body); border-radius: var(--r-control); }

.btn--primary { background: var(--acc); color: var(--on-acc); }
.btn--primary:hover:not(:disabled) { background: var(--acc-hover); }
.btn--primary:active:not(:disabled) { background: var(--acc-hover); }

.btn--secondary { background: var(--control-surface); color: var(--text); }
.btn--secondary:hover:not(:disabled) { background: var(--control-hover); }
.btn--secondary:active:not(:disabled) { background: var(--control-pressed); }

.btn--ghost { background: transparent; color: var(--fg-2); }
.btn--ghost:hover:not(:disabled) { background: var(--subtle-surface); color: var(--text); }
.btn--ghost:active:not(:disabled) { background: var(--control-pressed); }

.btn--danger { background: var(--danger-soft); color: var(--danger); border-color: var(--danger-line); }
.btn--danger:hover:not(:disabled) { background: color-mix(in srgb, var(--danger) 22%, transparent); }

.btn__icon { flex: none; }
.spinner {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 2px solid currentColor;
  border-right-color: transparent;
  animation: spin 0.7s linear infinite;
}
@keyframes spin { to { transform: rotate(360deg); } }
</style>
