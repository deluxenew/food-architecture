<script setup lang="ts">
import EntityGraph from '~/components/EntityGraph.vue';
import DetailPanel from '~/components/DetailPanel.vue';

const {
  model,
  error,
  status,
  entities,
  domains,
  filteredEntities,
  selected,
  selectedId,
  select,
  search,
  domainFilter,
  showInferred,
  nodes,
  edges,
} = useDataModel();
</script>

<template>
  <div class="app-shell">
    <div
      v-if="error"
      style="padding: 12px 16px; background: #7f1d1d; color: #fecaca; font-size: 13px;"
    >
      Не удалось загрузить <code>/data-model.json</code>. Сгенерируйте модель:
      <code>node scripts/generate-model.mjs ../backend public/data-model.json</code> (или
      <code>npm run model</code>). {{ String(error) }}
    </div>
    <div
      v-else-if="status === 'pending'"
      style="padding: 12px 16px; background: var(--panel); color: var(--muted); font-size: 13px;"
    >
      Загрузка модели данных…
    </div>

    <header class="app-header">
      <h1>Карта сущностей и связей БД</h1>
      <span v-if="model" class="meta">
        {{ model.meta.counts.entities }} сущностей · {{ model.meta.counts.fields }} полей ·
        {{ (model.meta.counts.relationsExplicit ?? 0) + (model.meta.counts.relationsInferred ?? 0) }} связей
        ({{ model.meta.counts.relationsExplicit ?? 0 }} явных + {{ model.meta.counts.relationsInferred ?? 0 }} неявных) ·
        сгенерировано {{ model.meta.generatedAt }}
      </span>
      <span class="spacer" />
      <label class="toggle">
        <input type="checkbox" v-model="showInferred" />
        показывать неявные связи
      </label>
    </header>

    <div class="app-main">
      <aside class="index">
        <div class="index-controls">
          <input v-model="search" class="search" type="text" placeholder="Поиск по имени / полю…" />
          <div class="domain-filters">
            <button :class="{ active: domainFilter === null }" @click="domainFilter = null">все</button>
            <button
              v-for="d in domains"
              :key="d"
              :class="{ active: domainFilter === d }"
              @click="domainFilter = d"
            >
              {{ d }}
            </button>
          </div>
        </div>
        <ul class="entity-list">
          <li
            v-for="e in filteredEntities"
            :key="e.id"
            :class="{ active: e.id === selectedId }"
            @click="select(e.id)"
          >
            <span class="el-name">{{ e.name }}</span>
            <span class="el-schema" :class="e.schema">{{ e.schema }}</span>
            <span class="el-domain">{{ e.domain }}</span>
          </li>
        </ul>
      </aside>

      <EntityGraph :nodes="nodes" :edges="edges" @select="select" />

      <DetailPanel :entity="selected" :entities="entities" @select="select" />
    </div>
  </div>
</template>