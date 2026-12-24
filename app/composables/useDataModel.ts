import { computed, ref } from 'vue';
import { type Edge, type Node } from '@vue-flow/core';
import type { DataModel, Entity } from '~/types/model';

// Концентрическая радиальная раскладка по «жирности» (числу связей).
const NODE_W = 220;    // ширина блока-сущности (смещение для центрирования)
const NODE_H = 140;    // оценка высоты блока
const RING_STEP = 320; // радиальный шаг между кольцами
const ARC_GAP = 300;   // дистанция между соседними узлами на кольце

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

  // Жирность сущности = число связей (исходящие + входящие), по полной модели.
  const degreeOf = computed(() => {
    const m: Record<string, number> = {};
    for (const e of entities.value) {
      m[e.id] = (e.relations?.length ?? 0) + (e.inbound?.length ?? 0);
    }
    return m;
  });

  // Раскладка: самый связный — в центр; вокруг — кольцами,
  // с убывающим числом связей (ближе к центру — жирнее).
  const positions = computed(() => {
    const deg = degreeOf.value;
    const list = [...filteredEntities.value].sort(
      (a, b) => (deg[b.id] ?? 0) - (deg[a.id] ?? 0) || a.id.localeCompare(b.id),
    );
    const pos: Record<string, { x: number; y: number }> = {};
    if (!list.length) return pos;
    const CX = 0;
    const CY = 0;
    // центр — самый жирный по связям
    pos[list[0].id] = { x: CX - NODE_W / 2, y: CY - NODE_H / 2 };
    let idx = 1;
    let ring = 1;
    while (idx < list.length) {
      const R = ring * RING_STEP;
      const cap = Math.max(1, Math.round((2 * Math.PI * R) / ARC_GAP));
      for (let j = 0; j < cap && idx < list.length; j++, idx++) {
        const ang = (2 * Math.PI * j) / cap - Math.PI / 2;
        pos[list[idx].id] = {
          x: CX + R * Math.cos(ang) - NODE_W / 2,
          y: CY + R * Math.sin(ang) - NODE_H / 2,
        };
      }
      ring++;
    }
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