<script setup lang="ts">
const model = defineModel<boolean>({ required: true });
defineProps<{ label?: string; disabled?: boolean; /** id of an element that describes the switch */ describedby?: string }>();
</script>

<template>
  <span class="sw" :class="{ 'sw--disabled': disabled }">
    <button
      type="button"
      role="switch"
      class="sw__track"
      :aria-checked="model"
      :aria-label="label"
      :aria-describedby="describedby"
      :disabled="disabled"
      @click="model = !model"
    >
      <span class="sw__thumb" />
      <span class="sw__mark" aria-hidden="true">{{ model ? '✓' : '×' }}</span>
    </button>
    <span v-if="label" class="sw__label" aria-hidden="true" @click="!disabled && (model = !model)">{{ label }}</span>
  </span>
</template>

<style scoped>
.sw { display: inline-flex; align-items: center; gap: var(--s-2); user-select: none; }
.sw--disabled { opacity: 0.45; }
.sw__track {
  position: relative;
  flex: none;
  width: var(--switch-w);
  height: var(--switch-h);
  padding: 0;
  border-radius: var(--switch-h);
  border: 1px solid var(--line-2);
  background: var(--slider-rail);
  transition: background var(--t-med) var(--ease), border-color var(--t-med) var(--ease);
}
.sw__track:disabled { cursor: not-allowed; }
.sw__track[aria-checked='true'] { background: var(--acc); border-color: var(--acc); }
.sw__thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: var(--switch-thumb);
  height: var(--switch-thumb);
  border-radius: 50%;
  background: var(--bg-0);
  box-shadow: 0 1px 2px var(--cap-shade);
  transition: transform var(--t-med) var(--ease), background var(--t-med) var(--ease);
}
.sw__track[aria-checked='true'] .sw__thumb { transform: translateX(24px); background: var(--on-acc); }
.sw__mark { position: absolute; right: 7px; top: 0; line-height: 22px; color: var(--bg-0); font-size: var(--fs-caption); pointer-events: none; }
.sw__track[aria-checked='true'] .sw__mark { left: 6px; right: auto; color: var(--on-acc); }
.sw__label { color: var(--fg-2); font-size: var(--fs-label); font-weight: var(--weight-control); cursor: pointer; }
.sw--disabled .sw__label { cursor: not-allowed; }
</style>
