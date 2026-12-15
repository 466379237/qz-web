<!--
 * 复盘本次事件范围 — 手动板块设置弹窗
-->
<template>
  <el-dialog v-model="visible" title="设置本次事件板块范围" width="620px" destroy-on-close>
    <div class="scope-dialog">
      <p class="scope-tip">
        系统已自动合并：持仓股行业/概念、当前投资板块、复盘日板块评分；这里可补充本次额外关注的板块（最多 20 个）。
      </p>
      <el-select
        v-model="pending"
        multiple
        filterable
        remote
        reserve-keyword
        :remote-method="searchBoards"
        :loading="searching"
        placeholder="搜索并选择概念板块"
        style="width: 100%;"
        value-key="sectorName"
      >
        <el-option
          v-for="b in boardOptions"
          :key="`${b.boardCode || ''}-${b.name}`"
          :label="b.name"
          :value="{ sectorName: b.name, sectorCode: b.boardCode || null }"
        />
      </el-select>
      <div class="selected-tags">
        <el-tag
          v-for="(s, idx) in pending"
          :key="`${s.sectorName}-${idx}`"
          closable
          size="small"
          @close="pending.splice(idx, 1)"
        >
          {{ s.sectorName }}
        </el-tag>
        <span v-if="!pending.length" class="empty-text">暂未手动指定板块</span>
      </div>
    </div>
    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="saving" @click="handleConfirm">保存并重新筛选</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
defineOptions({ name: 'ReviewEventScopeDialog' })

import { ref, computed, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { getConceptBoardList } from '@/api/conceptBoard'

const props = defineProps<{
  modelValue: boolean
  manualSectors: Array<{ sectorCode?: string | null; sectorName: string }>
  saving?: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  confirm: [manualSectors: Array<{ sectorCode: string | null; sectorName: string }>]
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (v) => emit('update:modelValue', v),
})

const boardOptions = ref<Array<{ name: string; boardCode?: string | null }>>([])
const searching = ref(false)
const pending = ref<Array<{ sectorCode: string | null; sectorName: string }>>([])

watch(
  () => props.modelValue,
  (open) => {
    if (!open) return
    pending.value = (props.manualSectors || []).map((s) => ({
      sectorCode: s.sectorCode || null,
      sectorName: s.sectorName,
    }))
    if (!boardOptions.value.length) searchBoards('')
  },
  { immediate: true },
)

async function searchBoards(keyword: string) {
  searching.value = true
  try {
    const res = await getConceptBoardList({ page: 1, pageSize: 50, keyword: keyword || undefined })
    const list = (res.data as any)?.list || (res.data as any) || []
    boardOptions.value = list.map((b: any) => ({
      name: String(b.name || ''),
      boardCode: b.boardCode ? String(b.boardCode) : null,
    })).filter((b: any) => b.name)
  } catch {
    boardOptions.value = []
  } finally {
    searching.value = false
  }
}

function handleConfirm() {
  if (pending.value.length > 20) {
    ElMessage.warning('手动板块最多 20 个')
    return
  }
  emit('confirm', pending.value.map((s) => ({
    sectorCode: s.sectorCode || null,
    sectorName: s.sectorName.trim(),
  })).filter((s) => s.sectorName))
}
</script>

<style scoped>
.scope-tip {
  margin: 0 0 10px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-secondary, #909399);
}
.selected-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
}
.empty-text {
  font-size: 12px;
  color: var(--text-secondary, #909399);
}
</style>
