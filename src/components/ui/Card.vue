<script setup lang="ts">
defineProps<{ title?: string; subtitle?: string }>();
</script>

<template>
  <section class="card">
    <header v-if="title || $slots.title || $slots.actions" class="card__head">
      <div>
        <h3 v-if="title || $slots.title" class="card__title"><slot name="title">{{ title }}</slot></h3>
        <p v-if="subtitle" class="card__sub">{{ subtitle }}</p>
      </div>
      <div v-if="$slots.actions" class="card__actions"><slot name="actions" /></div>
    </header>
    <slot />
  </section>
</template>

<style scoped>
.card {
  background: var(--panel);
  border: 1px solid transparent;
  border-radius: var(--r-card);
  padding: var(--panel-pad);
  display: flex;
  flex-direction: column;
  gap: var(--panel-gap);
  min-width: 0;
}
.card__head { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: var(--s-3); }
.card__head > div { min-width: 0; max-width: 100%; }
.card__title { font-size: var(--fs-card); font-weight: var(--weight-heading); line-height: var(--lh-heading); color: var(--text); }
.card__sub { margin-top: var(--s-2); color: var(--fg-2); font-size: var(--fs-body); line-height: var(--lh-body); }
.card__actions { display: flex; flex-wrap: wrap; gap: var(--s-2); align-items: center; }

@media (max-width: 899px) {
  .shell--generic .card__head { flex-wrap: wrap; }
  .shell--generic .card__head > div { min-width: 0; max-width: 100%; }
  .shell--generic .card__actions { flex-wrap: wrap; max-width: 100%; }
}
</style>
