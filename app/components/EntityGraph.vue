<script setup lang="ts">
import { VueFlow, type Edge, type Node } from '@vue-flow/core';
import { Background } from '@vue-flow/background';
import { Controls } from '@vue-flow/controls';
import { MiniMap } from '@vue-flow/minimap';
import EntityNode from './EntityNode.vue';

defineProps<{
  nodes: Node[];
  edges: Edge[];
}>();

const emit = defineEmits<{ (e: 'select', id: string | null): void }>();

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
      :nodes-draggable="true"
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
  </div>
</template>