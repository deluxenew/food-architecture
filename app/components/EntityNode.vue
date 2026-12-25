<script setup lang="ts">
import { computed } from 'vue';
import type { Entity, Geom } from '~/types/model';

const props = defineProps<{
  data: {
    entity: Entity;
    selected: boolean;
    dimmed: boolean;
    geom?: Geom;
    size: number;
  };
}>();

const e = computed(() => props.data.entity);
const size = computed(() => props.data.size);
const degree = computed(
  () => (e.value.relations?.length ?? 0) + (e.value.inbound?.length ?? 0),
);

// Вершины правильного n-угольника в координатах SVG (центр в size/2).
const points = computed(() => {
  const g = props.data.geom;
  const n = g?.faces ?? 4;
  const theta = g?.theta ?? 0;
  const r = size.value / 2;
  const c = r;
  const pts: string[] = [];
  for (let k = 0; k < n; k++) {
    const a = theta + (2 * Math.PI * k) / n;
    pts.push(`${(c + r * Math.cos(a)).toFixed(2)},${(c + r * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(' ');
});

const cls = computed(() => ({
  'entity-node': true,
  [`schema-${e.value.schema}`]: true,
  'is-selected': props.data.selected,
  'is-dimmed': props.data.dimmed,
}));
</script>

<template>
  <div :class="cls" :style="{ width: size + 'px', height: size + 'px' }">
    <svg :viewBox="`0 0 ${size} ${size}`" :width="size" :height="size" class="en-poly">
      <polygon :points="points" class="en-poly-shape" />
    </svg>
    <div class="en-label">
      <span class="en-name" :title="e.id">{{ e.name }}</span>
      <span class="en-count">{{ degree }} связ. · {{ e.fields.length }} пол.</span>
    </div>
  </div>
</template>

<style scoped>
.entity-node {
  position: relative;
  box-sizing: border-box;
}
.en-poly { position: absolute; inset: 0; overflow: visible; }
.en-poly-shape {
  fill: var(--panel);
  stroke: var(--border);
  stroke-width: 1.5;
}
.entity-node.schema-public .en-poly-shape { stroke: var(--public); }
.entity-node.schema-tenant .en-poly-shape { stroke: var(--tenant); }
.entity-node.is-selected .en-poly-shape {
  stroke: var(--accent);
  stroke-width: 2.5;
  fill: rgba(245, 158, 11, 0.12);
}
.entity-node.is-dimmed { opacity: 0.35; }
.en-label {
  position: absolute;
  top: 100%;
  left: 50%;
  transform: translateX(-50%);
  margin-top: 4px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 0;
  pointer-events: none;
  white-space: nowrap;
  max-width: 240px;
  background: rgba(15, 23, 42, 0.85);
  border: 1px solid rgba(51, 65, 85, 0.55);
  border-radius: 7px;
  padding: 3px 8px;
}
.en-name {
  font-size: 0.92rem;
  font-weight: 700;
  color: var(--text);
  line-height: 1.2;
}
.en-count {
  font-size: 0.72rem;
  color: var(--muted);
  line-height: 1.15;
}
</style>