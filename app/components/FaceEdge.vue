<script setup lang="ts">
import { computed } from 'vue';
import type { EdgeProps } from '@vue-flow/core';

// Кастомное ребро «грань → грань»: выходит из нормали грани источника,
// приходит к нормали грани цели (связанная сущность «напротив» грани).
const props = defineProps<EdgeProps>();

interface FacePt {
  x: number;
  y: number;
}
interface FaceData {
  active?: boolean;
  inferred?: boolean;
  column?: string | null;
  sourceFace?: FacePt;
  targetFace?: FacePt;
  sourceNormal?: number;
  targetNormal?: number;
}

const d = computed<FaceData>(() => (props.data ?? {}) as FaceData);
const sx = computed(() => d.value.sourceFace?.x ?? props.sourceX);
const sy = computed(() => d.value.sourceFace?.y ?? props.sourceY);
const tx = computed(() => d.value.targetFace?.x ?? props.targetX);
const ty = computed(() => d.value.targetFace?.y ?? props.targetY);

const geom = computed(() => {
  const x0 = sx.value;
  const y0 = sy.value;
  const x1 = tx.value;
  const y1 = ty.value;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy) || 1;
  const bend = Math.min(70, dist * 0.3);
  // Контрольные точки откладываются вдоль нормалей граней.
  const nS = d.value.sourceNormal ?? Math.atan2(dy, dx);
  const nT = d.value.targetNormal ?? Math.atan2(-dy, -dx);
  const c1x = x0 + Math.cos(nS) * bend;
  const c1y = y0 + Math.sin(nS) * bend;
  const c2x = x1 + Math.cos(nT) * bend;
  const c2y = y1 + Math.sin(nT) * bend;
  const path = `M ${x0.toFixed(1)} ${y0.toFixed(1)} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  // Направление наконечника — касательная в конце (P3 − P2).
  let ax = x1 - c2x;
  let ay = y1 - c2y;
  const al = Math.hypot(ax, ay) || 1;
  ax /= al;
  ay /= al;
  const px = -ay;
  const py = ax;
  const s = 7;
  const bx = x1 - ax * s;
  const by = y1 - ay * s;
  const w = s * 0.55;
  const arrow = `${x1.toFixed(1)},${y1.toFixed(1)} ${(bx + px * w).toFixed(1)},${(by + py * w).toFixed(1)} ${(bx - px * w).toFixed(1)},${(by - py * w).toFixed(1)}`;
  return { path, arrow };
});

const stroke = computed(() => {
  if (d.value.active) return '#f59e0b';
  if (d.value.inferred) return '#64748b';
  return '#475569';
});
const strokeWidth = computed(() => (d.value.active ? 2.5 : 1.2));
const dash = computed(() => (d.value.inferred && !d.value.active ? '5 5' : undefined));
</script>

<template>
  <g class="face-edge" :opacity="d.active ? 1 : d.inferred ? 0.55 : 0.75">
    <path :d="geom.path" :stroke="stroke" :stroke-width="strokeWidth" :stroke-dasharray="dash" fill="none" />
    <polygon :points="geom.arrow" :fill="stroke" />
  </g>
</template>