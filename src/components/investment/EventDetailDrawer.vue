<!--
 * 关注事件 — 详情抽屉（含 AI 评估结果）
-->
<template>
  <el-drawer
    v-model="visible"
    :title="drawerTitle"
    size="640px"
    destroy-on-close
  >
    <template v-if="event">
      <el-descriptions :column="1" border size="small" class="event-meta">
        <el-descriptions-item label="ID">{{ event.id }}</el-descriptions-item>
        <el-descriptions-item label="事件">{{ event.title }}</el-descriptions-item>
        <el-descriptions-item label="发生时间">{{ formatDateTime(event.occurredAt) }}</el-descriptions-item>
        <el-descriptions-item label="关注时间">{{ formatDateTime(event.followedAt) }}</el-descriptions-item>
        <el-descriptions-item label="等级">
          <el-tag size="small" :type="levelTagType(event.level)">{{ levelLabel(event.level) }}</el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="状态">
          <el-tag size="small" :type="statusTagType(event.status)">{{ statusLabel(event.status) }}</el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="AI 评估状态">
          <el-tag size="small" :type="aiEvalTagType(event.aiEvalStatus)">
            {{ aiEvalLabel(event.aiEvalStatus) }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item v-if="event.evaluatedAt" label="评估时间">
          {{ formatDateTime(event.evaluatedAt) }}
        </el-descriptions-item>
        <el-descriptions-item v-if="event.content" label="事件详情">
          <div class="event-content">{{ event.content }}</div>
        </el-descriptions-item>
        <el-descriptions-item v-if="event.note" label="备注">{{ event.note }}</el-descriptions-item>
        <el-descriptions-item v-if="event.aiSuggest" label="AI 建议">{{ event.aiSuggest }}</el-descriptions-item>
      </el-descriptions>

      <template v-if="aiResult">
        <h4 class="section-title">主题预判</h4>
        <el-table
          v-if="aiResult.themes?.length"
          :data="aiResult.themes"
          size="small"
          stripe
          class="section-table"
        >
          <el-table-column prop="name" label="主题" min-width="120" />
          <el-table-column prop="reason" label="理由" min-width="200" show-overflow-tooltip />
        </el-table>
        <el-empty v-else description="暂无主题预判" :image-size="56" />

        <h4 class="section-title">受影响板块</h4>
        <el-table
          v-if="aiResult.affectedSectors?.length"
          :data="aiResult.affectedSectors"
          size="small"
          stripe
          class="section-table"
        >
          <el-table-column prop="name" label="板块" min-width="120" />
          <el-table-column prop="reason" label="理由" min-width="200" show-overflow-tooltip />
        </el-table>
        <el-empty v-else description="暂无板块影响" :image-size="56" />

        <h4 class="section-title">受影响股票</h4>
        <el-table
          v-if="aiResult.affectedStocks?.length"
          :data="aiResult.affectedStocks"
          size="small"
          stripe
          class="section-table"
        >
          <el-table-column prop="code" label="代码" width="88" />
          <el-table-column prop="name" label="名称" min-width="96" show-overflow-tooltip />
          <el-table-column prop="impact" label="影响" width="72" />
          <el-table-column label="现价" width="80" align="right">
            <template #default="{ row }">{{ formatPrice(row.price) }}</template>
          </el-table-column>
          <el-table-column label="涨跌幅" width="88" align="right">
            <template #default="{ row }">
              <span :class="changeClass(row.changePct)">{{ formatPct(row.changePct) }}</span>
            </template>
          </el-table-column>
          <el-table-column prop="reason" label="理由" min-width="160" show-overflow-tooltip />
        </el-table>
        <el-empty v-else description="暂无股票影响" :image-size="56" />
      </template>

      <el-empty
        v-else-if="event.aiEvalStatus === 'AI_RUNNING'"
        description="AI 正在评估中，请稍候刷新"
        :image-size="80"
      />
      <el-empty
        v-else-if="event.aiEvalStatus === 'PENDING'"
        description="等待 AI 评估"
        :image-size="80"
      />
      <el-empty
        v-else-if="event.aiEvalStatus === 'AI_ERROR'"
        :description="event.aiSuggest || 'AI 评估失败'"
        :image-size="80"
      />
      <el-empty v-else description="暂无 AI 评估详情" :image-size="80" />

      <el-collapse v-if="event.aiRaw" class="raw-collapse">
        <el-collapse-item title="查看 AI 原始 JSON" name="raw">
          <pre class="raw-pre">{{ event.aiRaw }}</pre>
        </el-collapse-item>
      </el-collapse>
    </template>
  </el-drawer>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { InvestmentEvent, InvestmentEventAiResult } from '@/types'
import { formatDateTime } from '@/utils/format'
import {
  levelLabel,
  levelTagType,
  statusLabel,
  statusTagType,
  aiEvalLabel,
  aiEvalTagType,
} from '@/utils/investmentEvent'

const props = defineProps<{
  modelValue: boolean
  event: InvestmentEvent | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (v) => emit('update:modelValue', v),
})

const drawerTitle = computed(() => {
  if (!props.event) return '事件详情'
  return `事件详情 · ${props.event.title}`
})

const aiResult = computed<InvestmentEventAiResult | null>(() => {
  if (!props.event?.aiRaw) return null
  try {
    const parsed = JSON.parse(props.event.aiRaw)
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
})

function formatPrice(price: number | null | undefined) {
  if (price == null) return '-'
  return Number(price).toFixed(2)
}

function formatPct(pct: number | null | undefined) {
  if (pct == null) return '-'
  const sign = pct >= 0 ? '+' : ''
  return `${sign}${Number(pct).toFixed(2)}%`
}

function changeClass(pct: number | null | undefined) {
  if (pct == null) return ''
  if (pct > 0) return 'text-up'
  if (pct < 0) return 'text-down'
  return ''
}
</script>

<style scoped>
.event-meta {
  margin-bottom: 16px;
}

.event-content {
  white-space: pre-wrap;
  word-break: break-word;
}

.section-title {
  margin: 16px 0 8px;
  font-size: 14px;
  font-weight: 600;
}

.section-table {
  margin-bottom: 8px;
}

.raw-collapse {
  margin-top: 16px;
  border: none;
}

.raw-pre {
  margin: 0;
  padding: 10px 12px;
  max-height: 320px;
  overflow: auto;
  background: var(--el-fill-color-light);
  border-radius: 6px;
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 12px;
  line-height: 1.5;
}

.text-up {
  color: var(--el-color-danger);
}

.text-down {
  color: var(--el-color-success);
}
</style>
