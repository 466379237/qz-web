<template>
  <!-- 父行：作用于该股全部子行，不提供单笔第二腿（避免误触某一笔） -->
  <template v-if="row.isGroup">
    <el-button size="small" type="primary" link @click="emit('batch-mark-group', row)">批量条件单</el-button>
    <el-button size="small" type="primary" link @click="emit('open-drawer', row)">打开做T</el-button>
  </template>
  <template v-else-if="row.entryType === 'RECORD'">
    <el-button size="small" type="primary" link @click="emit('open-detail', row)">详情</el-button>
    <el-button v-if="isPendingStatus(row.status)" size="small" type="primary" link @click="emit('open-drawer', row)">
      {{ closeSideLabel(row.direction) }}
    </el-button>
    <el-button size="small" link @click="emit('mark-condition', row)">条件单</el-button>
    <el-button v-if="isPendingStatus(row.status)" size="small" type="warning" link @click="emit('close-record', row)">
      结束
    </el-button>
  </template>
  <template v-else>
    <el-button size="small" type="primary" link @click="emit('edit-watch', row)">编辑</el-button>
    <el-button size="small" type="warning" link @click="emit('renew-watch', row)">续期</el-button>
    <el-button size="small" type="danger" link @click="emit('remove-watch', row)">移除</el-button>
  </template>
</template>

<script setup lang="ts">
import { closeSideLabel, isPendingStatus } from '@/utils/doTEntryDisplay'
import type { DoTEntry } from '@/types/doT'

/**
 * 操作列：父行只保留「批量条件单 / 打开该股做T」；
 * 子行与监听行沿用原有的单条操作，避免聚合后无法精确处理某一笔。
 */
defineProps<{ row: DoTEntry }>()

const emit = defineEmits<{
  'open-detail': [row: DoTEntry]
  'open-drawer': [row: DoTEntry]
  'mark-condition': [row: DoTEntry]
  'close-record': [row: DoTEntry]
  'edit-watch': [row: DoTEntry]
  'renew-watch': [row: DoTEntry]
  'remove-watch': [row: DoTEntry]
  'batch-mark-group': [row: DoTEntry]
}>()
</script>
