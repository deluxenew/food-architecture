<script setup lang="ts">
import { VueFlow, type Edge, type Node } from '@vue-flow/core';
import { Background } from '@vue-flow/background';
import { Controls } from '@vue-flow/controls';
import { MiniMap } from '@vue-flow/minimap';
import EntityNode from './EntityNode.vue';
import FaceEdge from './FaceEdge.vue';

defineProps<{
  nodes: Node[];
  edges: Edge[];
}>();

const emit = defineEmits<{ (e: 'select', id: string | null): void }>();

// Кастомный тип ребра «грань → грань» (v1: регистрация через edgeTypes).
const edgeTypes = { face: FaceEdge };

function onNodeClick({ node }: { node: Node }) {
  emit('select', node.id);
}
function onPaneClick() {
  emit('select', null);
}
</script>

<template>
  <div class="graph-wrap">
    <VueFlow
      :nodes="nodes"
      :edges="edges"
      :edge-types="edgeTypes"
      :nodes-draggable="false"
      :elements-selectable="true"
      fit-view-on-init
      @node-click="onNodeClick"
      @pane-click="onPaneClick"
    >
      <template #node-entity="nodeProps">
        <EntityNode :data="nodeProps.data" />
      </template>
      <Background :gap="24" pattern-color="rgba(148,163,184,0.12)" />
      <Controls position="bottom-left" />
      <MiniMap position="bottom-right" :pannable="true" :zoomable="true" />
    </VueFlow>
    <div v-if="nodes.length === 0" class="graph-empty">
      Все сущности скрыты фильтром — очистите поиск или доменный фильтр.
    </div>
    <div class="graph-legend">
      <div class="lg-row"><span class="lg-poly"></span> размер полигона ∝ числу связей</div>
      <div class="lg-row"><span class="lg-line lg-explicit"></span> явная связь (FK)</div>
      <div class="lg-row"><span class="lg-line lg-inferred"></span> неявная связь</div>
      <div class="lg-row"><span class="lg-line lg-active"></span> связь выбранной сущности</div>
    </div>
  </div>
</template>

<style scoped>
.graph-wrap { position: relative; }
.graph-legend {
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 5;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  background: rgba(15, 23, 42, 0.88);
  border: 1px solid var(--border);
  border-radius: 8px;
  font-size: 12px;
  color: var(--muted);
  pointer-events: none;
}
.lg-row { display: flex; align-items: center; gap: 8px; }
.lg-poly {
  width: 11px;
  height: 11px;
  flex: 0 0 auto;
  background: var(--panel);
  border: 1.5px solid var(--public);
  transform: rotate(45deg);
  border-radius: 2px;
}
.lg-line { width: 22px; height: 0; flex: 0 0 auto; border-top: 2px solid; }
.lg-explicit { border-top-color: #64748b; }
.lg-inferred { border-top-color: #64748b; border-top-style: dashed; }
.lg-active { border-top-color: var(--accent); }
</style>