import { computed, ref } from 'vue';
import { type Edge, type Node } from '@vue-flow/core';
import type { DataModel, Entity } from '~/types/model';

const COL_W = 300; // расстояние между домен-колонками
const ROW_H = 150; // расстояние между сущностями в колонке

export function useDataModel() {
  const { data: model, error, status } = useFetch<DataModel>('/data-model.json');

  const selectedId = ref<string | null>(null);
  const search = ref('');
  const domainFilter = ref<string | null>(null);
  const showInferred = ref(true);

  const entities = computed<Entity[]>(() => model.value?.entities ?? []);

  const domains = computed(() =>
    [...new Set(entities.value.map((e) => e.domain))].sort(),
  );

  const filteredEntities = computed(() => {
    let list = entities.value;
    if (domainFilter.value) list = list.filter((e) => e.domain === domainFilter.value);
    const q = search.value.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (e) =>
          e.name.toLowerCase().includes(q) ||
          e.domain.toLowerCase().includes(q) ||
          e.fields.some((f) => f.name.toLowerCase().includes(q) || f.column.toLowerCase().includes(q)),
      );
    }
    return list;
  });

  const selected = computed(() => entities.value.find((e) => e.id === selectedId.value) ?? null);

  function select(id: string | null) {
    selectedId.value = id;
  }

  // Раскладка: домены — колонки, сущности внутри колонки — строки.
  const positions = computed(() => {
    const pos: Record<string, { x: number; y: number }> = {};
    domains.value.forEach((d, di) => {
      const inDomain = entities.value
        .filter((e) => e.domain === d)
        .sort((a, b) => a.schema.localeCompare(b.schema) || a.name.localeCompare(b.name));
      inDomain.forEach((e, ri) => {
        pos[e.id] = { x: di * COL_W, y: ri * ROW_H };
      });
    });
    return pos;
  });

  const visibleIds = computed(() => new Set(filteredEntities.value.map((e) => e.id)));

  function isNeighbor(id: string): boolean {
    if (!selectedId.value) return true;
    if (id === selectedId.value) return true;
    const sel = entities.value.find((e) => e.id === selectedId.value);
    if (!sel) return true;
    const out = (sel.relations ?? []).some((r) => r.to === id);
    const inn = (sel.inbound ?? []).some((r) => r.from === id);
    return out || inn;
  }

  const nodes = computed<Node[]>(() => {
    const pos = positions.value;
    return filteredEntities.value.map((e) => ({
      id: e.id,
      type: 'entity',
      position: pos[e.id] ?? { x: 0, y: 0 },
      data: {
        entity: e,
        selected: e.id === selectedId.value,
        dimmed: selectedId.value !== null && !isNeighbor(e.id),
      },
    }));
  });

  function edgeStyle(inferred: boolean, active: boolean): Record<string, string | number> {
    const style: Record<string, string | number> = { strokeWidth: active ? 2.5 : 1.2 };
    if (active) style.stroke = '#f59e0b';
    else if (inferred) style.stroke = '#64748b';
    else style.stroke = '#475569';
    if (inferred && !active) style.strokeDasharray = '5 5';
    return style;
  }

  const edges = computed<Edge[]>(() => {
    const out: Edge[] = [];
    for (const e of entities.value) {
      if (!visibleIds.value.has(e.id)) continue;
      for (const r of e.relations ?? []) {
        if (r.inferred && !showInferred.value) continue;
        if (!visibleIds.value.has(r.to)) continue;
        const active = selectedId.value !== null && (e.id === selectedId.value || r.to === selectedId.value);
        out.push({
          id: `${e.id}->${r.to}:${r.column ?? ''}`,
          source: e.id,
          target: r.to,
          data: { active, inferred: r.inferred, column: r.column },
          style: edgeStyle(r.inferred, active),
          markerEnd: 'arrowclosed',
        });
      }
    }
    return out;
  });

  return {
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
  };
}