<script setup lang="ts">
import type { Entity } from '~/types/model';

defineProps<{
  data: { entity: Entity; selected: boolean; dimmed: boolean };
}>();
</script>

<template>
  <div
    class="entity-node"
    :class="[
      `schema-${data.entity.schema}`,
      { 'is-selected': data.selected, 'is-dimmed': data.dimmed },
    ]"
  >
    <div class="en-head">
      <span class="en-name" :title="data.entity.id">{{ data.entity.name }}</span>
      <span class="en-badge" :class="data.entity.schema">{{ data.entity.schema }}</span>
    </div>
    <div class="en-domain">{{ data.entity.domain }}</div>
    <div class="en-fields">
      <span
        v-for="f in data.entity.fields.slice(0, 5)"
        :key="f.name"
        class="en-field"
        :class="{ pk: f.primaryKey }"
        :title="`${f.name}: ${f.type}${f.notNull ? ' NOT NULL' : ''}`"
      >
        {{ f.name }}<template v-if="f.primaryKey"> 🔑</template>
      </span>
      <span v-if="data.entity.fields.length > 5" class="en-more">
        +{{ data.entity.fields.length - 5 }}
      </span>
    </div>
    <div class="en-count">
      {{ data.entity.fields.length }} полей ·
      {{ (data.entity.relations?.length ?? 0) + (data.entity.inbound?.length ?? 0) }} связей
    </div>
  </div>
</template>