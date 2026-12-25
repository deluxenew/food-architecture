<script setup lang="ts">
import { computed } from 'vue';
import type { Entity } from '~/types/model';

const props = defineProps<{
  entity: Entity | null;
  entities: Entity[];
}>();

const emit = defineEmits<{ (e: 'select', id: string): void }>();

const nameOf = computed(() => {
  const map = new Map(props.entities.map((e) => [e.id, e.name]));
  return (id: string) => map.get(id) ?? id;
});

const enumFields = computed(() =>
  (props.entity?.fields ?? []).filter((f) => f.enumValues && f.enumValues.length > 0),
);
</script>

<template>
  <aside class="detail">
    <template v-if="entity">
      <header>
        <h2>{{ entity.name }}</h2>
        <span class="badge" :class="entity.schema">{{ entity.schema }}</span>
        <span class="dom">домен: {{ entity.domain }}</span>
      </header>
      <p class="src">источник: {{ entity.source }}</p>

      <section>
        <h3>Структура · {{ entity.fields.length }} полей</h3>
        <table class="fields">
          <tr v-for="f in entity.fields" :key="f.name">
            <td class="fname">
              {{ f.name }}<span v-if="f.primaryKey" class="pk">PK</span>
            </td>
            <td class="ftype">
              {{ f.type }}<template v-if="f.length">({{ f.length }})</template
              ><template v-if="f.isArray">[]</template>
            </td>
            <td class="fopt">
              <span v-if="f.notNull">NOT NULL</span>
              <span v-if="f.unique">UNIQUE</span>
              <span v-if="f.default !== undefined">= {{ f.default }}</span>
            </td>
          </tr>
        </table>
        <div v-for="f in enumFields" :key="f.name" class="enum-block">
          <b>{{ f.name }}</b>: {{ f.enumValues!.join(', ') }}
        </div>
      </section>

      <section v-if="entity.relations && entity.relations.length">
        <h3>Исходящие связи · {{ entity.relations.length }}</h3>
        <ul class="rel">
          <li v-for="r in entity.relations" :key="`${r.to}:${r.column ?? ''}`" @click="emit('select', r.to)">
            <span>→ {{ nameOf(r.to) }}</span>
            <code v-if="r.column">{{ r.column }}</code>
            <span v-if="r.inferred" class="tag inferred">неявная</span>
            <span v-if="r.onDelete" class="tag">{{ r.onDelete }}</span>
          </li>
        </ul>
      </section>

      <section v-if="entity.inbound && entity.inbound.length">
        <h3>Входящие связи · {{ entity.inbound.length }}</h3>
        <ul class="rel">
          <li v-for="r in entity.inbound" :key="`${r.from}:${r.column ?? ''}`" @click="emit('select', r.from)">
            <span>← {{ nameOf(r.from) }}</span>
            <code v-if="r.column">{{ r.column }}</code>
            <span v-if="r.inferred" class="tag inferred">неявная</span>
          </li>
        </ul>
      </section>
    </template>

    <div v-else class="empty">
      <svg class="empty-icon" viewBox="0 0 48 48" width="48" height="48" aria-hidden="true">
        <polygon points="24,4 42,14 42,34 24,44 6,34 6,14" fill="none" stroke="currentColor" stroke-width="2" />
        <circle cx="24" cy="24" r="5" fill="currentColor" opacity="0.5" />
      </svg>
      <p>Выберите сущность в графе или в списке слева — здесь появится её полная структура и связи.</p>
    </div>
  </aside>
</template>