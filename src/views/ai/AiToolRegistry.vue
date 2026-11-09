<!--
 * AI 工具注册清单（只读）
 * 数据源：GET /ai/tools（瘦投影）、GET /ai/tools/:key（含 input_schema）
 * 从 AI 工作流页拆出独立菜单项：工作流是「怎么串」，工具清单是「能调什么」
-->
<template>
  <AiToolRegistryCard />
</template>

<script setup lang="ts">
defineOptions({ name: 'AiToolRegistry' })

import AiToolRegistryCard from './components/AiToolRegistryCard.vue'
</script>
