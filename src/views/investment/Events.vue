<!--
 * 关注事件 — 占位页
-->
<template>
  <BaseCard title="关注事件" body-padding="48px 24px">
    <div class="placeholder">
      <el-empty description="功能开发中" />
    </div>
  </BaseCard>
</template>

<script setup lang="ts">
import { BaseCard } from '@/components/base'
</script>

<style scoped>
.placeholder {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 240px;
}
</style>
