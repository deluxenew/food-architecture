import { computed, ref } from 'vue';
import { type Edge, type Node } from '@vue-flow/core';
import type { DataModel, Entity } from '~/types/model';

// ─────────────────────────────────────────────────────────────────────────────
// Геометрия узлов: сущность = правильный многоугольник («связной полигон»).
//  • граней = числу связей сущности, но НЕ МЕНЕЕ MIN_FACES (минимум 4);
//  • длина КАЖДОЙ грани фиксирована (SIDE_LEN) — полигон растёт только за счёт
//    числа граней, т.е. чем больше связей, тем крупнее фигура;
//  • каждая связь выходит наружу по нормали своей грани: связанная сущность
//    стоит «напротив» этой грани, по направлению нормали;
//  • полигон поворачивается (theta) так, чтобы нормали граней смотрели на соседей.
// ─────────────────────────────────────────────────────────────────────────────
const SIDE_LEN = 26;   // фиксированная длина одной грани (px)
const MIN_FACES = 4;   // минимум граней у любой сущности
const GAP = 46;        // зазор между полигонами при коллизии

interface Pt { x: number; y: number }

// Огибающий радиус правильного n-угольника с фиксированной стороной SIDE_LEN.
function circumradius(faces: number): number {
  return SIDE_LEN / (2 * Math.sin(Math.PI / faces));
}
// Апофема (расстояние от центра до середины грани).
function apothemOf(radius: number, faces: number): number {
  return radius * Math.cos(Math.PI / faces);
}
function normAngle(a: number): number {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}
// Нормаль k-й грани при повороте theta.
function faceNormal(theta: number, k: number, faces: number): number {
  return theta + (2 * Math.PI * (k + 0.5)) / faces;
}
// Точка на середине k-й грани (якорь для ребра).
function faceAnchor(center: Pt, apothem: number, normal: number): Pt {
  return { x: center.x + apothem * Math.cos(normal), y: center.y + apothem * Math.sin(normal) };
}
// Индекс грани, чья нормаль ближе всего к направлению dir.
function closestFace(dir: number, theta: number, faces: number): number {
  let best = 0;
  let bestDiff = Infinity;
  for (let k = 0; k < faces; k++) {
    const diff = Math.abs(normAngle(dir - faceNormal(theta, k, faces)));
    if (diff < bestDiff) { bestDiff = diff; best = k; }
  }
  return best;
}
// Цircular mean направлений (среднее направление единичных векторов).
function circularMean(dirs: number[]): number {
  if (dirs.length === 0) return 0;
  let sx = 0;
  let sy = 0;
  for (const d of dirs) { sx += Math.cos(d); sy += Math.sin(d); }
  return Math.atan2(sy, sx);
}

interface Geom { faces: number; radius: number; apothem: number; theta: number }

// Сплошная раскладка позиций (Fruchterman–Reingold + радиальная по degree +
// жёсткая коллизия С УЧЁТОМ РАДИУСОВ полигонов — крупные не накладываются).
function forceLayout(
  ents: Entity[],
  deg: Record<string, number>,
  radii: Record<string, number>,
): Record<string, Pt> {
  const N = ents.length;
  if (N === 0) return {};
  const idxOf: Record<string, number> = {};
  ents.forEach((e, i) => { idxOf[e.id] = i; });
  const maxDeg = Math.max(1, ...ents.map((e) => deg[e.id] ?? 0));

  const eset = new Set<string>();
  const uedges: Array<[number, number]> = [];
  ents.forEach((e, i) => {
    for (const r of e.relations ?? []) {
      const j = idxOf[r.to];
      if (j == null) continue;
      const k = i < j ? `${i}-${j}` : `${j}-${i}`;
      if (!eset.has(k)) { eset.add(k); uedges.push([i, j]); }
    }
  });

  const order = ents
    .map((e, i) => ({ i, d: deg[e.id] ?? 0, id: e.id }))
    .sort((a, b) => b.d - a.d || a.id.localeCompare(b.id))
    .map((x) => x.i);
  const rootIdx = order[0];

  const pos: Pt[] = new Array(N);
  order.forEach((i, k) => {
    if (k === 0) { pos[i] = { x: 0, y: 0 }; return; }
    const r = 120 + k * 26;
    const a = k * 2.399963;
    pos[i] = { x: r * Math.cos(a), y: r * Math.sin(a) };
  });
  const vel: Pt[] = pos.map(() => ({ x: 0, y: 0 }));

  const ITER = 420;
  const REP = 60000;
  const K = 0.006, L = 300;
  const R = 0.05;
  const DAMP = 0.9, STEP = 0.02, VMAX = 24;

  for (let it = 0; it < ITER; it++) {
    const fx = new Array(N).fill(0);
    const fy = new Array(N).fill(0);

    for (let i = 0; i < N; i++) {
      for (let j = i + 1; j < N; j++) {
        const pi = pos[i]!;
        const pj = pos[j]!;
        let dx = pi.x - pj.x;
        let dy = pi.y - pj.y;
        let d2 = dx * dx + dy * dy;
        if (d2 < 0.01) { d2 = 0.01; dx = 0.1; dy = 0.1; }
        const d = Math.sqrt(d2);
        const f = REP / d2;
        fx[i]! += (dx / d) * f; fy[i]! += (dy / d) * f;
        fx[j]! -= (dx / d) * f; fy[j]! -= (dy / d) * f;
      }
    }
    for (const [i, j] of uedges) {
      const pi = pos[i]!;
      const pj = pos[j]!;
      const dx = pj.x - pi.x;
      const dy = pj.y - pi.y;
      const d = Math.max(1, Math.hypot(dx, dy));
      const f = K * (d - L);
      fx[i]! += (dx / d) * f; fy[i]! += (dy / d) * f;
      fx[j]! -= (dx / d) * f; fy[j]! -= (dy / d) * f;
    }
    for (let i = 0; i < N; i++) {
      const dnode = deg[ents[i]!.id] ?? 0;
      const targetR = 60 + (1 - dnode / maxDeg) * 700;
      const Rw = R * (0.25 + 0.75 * dnode / maxDeg);
      const pi = pos[i]!;
      const d = Math.max(1, Math.hypot(pi.x, pi.y));
      const f = Rw * (d - targetR);
      fx[i]! -= (pi.x / d) * f; fy[i]! -= (pi.y / d) * f;
    }
    for (let i = 0; i < N; i++) {
      if (i === rootIdx) { const p = pos[i]!; p.x = 0; p.y = 0; const v = vel[i]!; v.x = 0; v.y = 0; continue; }
      const v = vel[i]!;
      v.x = (v.x + fx[i]! * STEP) * DAMP;
      v.y = (v.y + fy[i]! * STEP) * DAMP;
      v.x = Math.max(-VMAX, Math.min(VMAX, v.x));
      v.y = Math.max(-VMAX, Math.min(VMAX, v.y));
      const p = pos[i]!;
      p.x += v.x;
      p.y += v.y;
    }
    // Жёсткая коллизия с учётом радиусов полигонов.
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < N; i++) {
        for (let j = i + 1; j < N; j++) {
          const pi = pos[i]!;
          const pj = pos[j]!;
          const dx = pi.x - pj.x;
          const dy = pi.y - pj.y;
          const d = Math.hypot(dx, dy);
          const minD = radii[ents[i]!.id]! + radii[ents[j]!.id]! + GAP;
          if (d < minD) {
            if (d < 0.01) { pi.x += 0.1; continue; }
            const push = (minD - d) / 2;
            const ux = dx / d;
            const uy = dy / d;
            if (i !== rootIdx) { pi.x += ux * push; pi.y += uy * push; }
            if (j !== rootIdx) { pj.x -= ux * push; pj.y -= uy * push; }
          }
        }
      }
    }
  }

  const out: Record<string, Pt> = {};
  ents.forEach((e, i) => { out[e.id] = pos[i]!; });
  return out;
}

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

  // Число связей (исходящие + входящие) по полной модели.
  const degreeOf = computed(() => {
    const m: Record<string, number> = {};
    for (const e of entities.value) {
      m[e.id] = (e.relations?.length ?? 0) + (e.inbound?.length ?? 0);
    }
    return m;
  });

  // Число граней = max(MIN_FACES, число связей). Радиус — из фиксированной грани.
  const facesOf = computed(() => {
    const m: Record<string, number> = {};
    for (const e of entities.value) {
      m[e.id] = Math.max(MIN_FACES, degreeOf.value[e.id] ?? 0);
    }
    return m;
  });
  const radiiOf = computed(() => {
    const m: Record<string, number> = {};
    for (const e of entities.value) {
      m[e.id] = circumradius(facesOf.value[e.id] ?? MIN_FACES);
    }
    return m;
  });

  // Позиции центров (сила, коллизия с учётом радиусов). Считаются ОДИН раз.
  const layout = computed<Record<string, Pt>>(() =>
    forceLayout(entities.value, degreeOf.value, radiiOf.value),
  );

  // Ориентация полигона: нормали граней смотрят на соседей.
  const geoms = computed<Record<string, Geom>>(() => {
    const lay = layout.value;
    const m: Record<string, Geom> = {};
    for (const e of entities.value) {
      const center = lay[e.id];
      if (!center) continue;
      const faces = facesOf.value[e.id] ?? MIN_FACES;
      const radius = radiiOf.value[e.id] ?? circumradius(MIN_FACES);
      const apothem = apothemOf(radius, faces);
      const dirs: number[] = [];
      for (const r of e.relations ?? []) {
        const c = lay[r.to];
        if (c) dirs.push(Math.atan2(c.y - center.y, c.x - center.x));
      }
      for (const r of e.inbound ?? []) {
        const c = lay[r.from];
        if (c) dirs.push(Math.atan2(c.y - center.y, c.x - center.x));
      }
      // Поворот так, чтобы средняя нормаль совпала со средним направлением на соседей.
      const theta = dirs.length > 0 ? circularMean(dirs) - Math.PI / faces : 0;
      m[e.id] = { faces, radius, apothem, theta };
    }
    return m;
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

  // Узлы: полигон вписан в квадрат 2R×2R; позиция = центр − R.
  const nodes = computed<Node[]>(() => {
    const lay = layout.value;
    return filteredEntities.value.map((e) => {
      const center = lay[e.id] ?? { x: 0, y: 0 };
      const g = geoms.value[e.id];
      const radius = g?.radius ?? circumradius(MIN_FACES);
      return {
        id: e.id,
        type: 'entity',
        position: { x: center.x - radius, y: center.y - radius },
        data: {
          entity: e,
          selected: e.id === selectedId.value,
          dimmed: selectedId.value !== null && !isNeighbor(e.id),
          geom: g,
          size: radius * 2,
        },
      };
    });
  });

  function edgeStyle(inferred: boolean, active: boolean): Record<string, string | number> {
    const style: Record<string, string | number> = { strokeWidth: active ? 2.5 : 1.2 };
    if (active) style.stroke = '#f59e0b';
    else if (inferred) style.stroke = '#64748b';
    else style.stroke = '#475569';
    if (inferred && !active) style.strokeDasharray = '5 5';
    return style;
  }

  // Якоря граней для ребра: от грани source (смотрит на target) к грани target
  // (смотрит на source) — связь идёт «напротив грани» по нормали.
  const edges = computed<Edge[]>(() => {
    const lay = layout.value;
    const out: Edge[] = [];
    for (const e of entities.value) {
      if (!visibleIds.value.has(e.id)) continue;
      const gS = geoms.value[e.id];
      const cS = lay[e.id];
      if (!gS || !cS) continue;
      for (const r of e.relations ?? []) {
        if (r.inferred && !showInferred.value) continue;
        if (!visibleIds.value.has(r.to)) continue;
        const gT = geoms.value[r.to];
        const cT = lay[r.to];
        const active = selectedId.value !== null && (e.id === selectedId.value || r.to === selectedId.value);

        let sourceFace: Pt | undefined;
        let targetFace: Pt | undefined;
        let sourceNormal: number | undefined;
        let targetNormal: number | undefined;
        if (gT && cT) {
          const dirS = Math.atan2(cT.y - cS.y, cT.x - cS.x);
          const kS = closestFace(dirS, gS.theta, gS.faces);
          sourceNormal = faceNormal(gS.theta, kS, gS.faces);
          sourceFace = faceAnchor(cS, gS.apothem, sourceNormal);
          const dirT = Math.atan2(cS.y - cT.y, cS.x - cT.x);
          const kT = closestFace(dirT, gT.theta, gT.faces);
          targetNormal = faceNormal(gT.theta, kT, gT.faces);
          targetFace = faceAnchor(cT, gT.apothem, targetNormal);
        }
        out.push({
          id: `${e.id}->${r.to}:${r.column ?? ''}`,
          source: e.id,
          target: r.to,
          type: 'face',
          data: { active, inferred: r.inferred, column: r.column, sourceFace, targetFace, sourceNormal, targetNormal },
          style: edgeStyle(r.inferred, active),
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