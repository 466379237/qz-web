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
        <el-descriptions-item label="持续关注">
          <el-tag size="small" :type="followExpireCell(event).tagType as any">
            {{ followExpireCell(event).text }}
          </el-tag>
          <span v-if="event.followExpireAt && event.status !== 'IGNORED'" class="expire-date">
            （{{ formatDateTime(event.followExpireAt) }} 到期）
          </span>
        </el-descriptions-item>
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

      <!-- 关联股票（手动 + AI 自动） -->
      <div class="linked-stocks">
        <div class="linked-stocks__header">
          <h4 class="section-title">关联股票</h4>
          <el-button
            v-if="canSyncAffected"
            size="small"
            type="primary"
            link
            :loading="syncingAffected"
            @click="handleSyncAffected"
          >
            从受影响股票加入
          </el-button>
        </div>
        <el-table
          v-if="event.stocks?.length"
          :data="event.stocks"
          size="small"
          stripe
          class="section-table"
        >
          <el-table-column prop="stockCode" label="代码" width="88" />
          <el-table-column prop="stockName" label="名称" min-width="96" show-overflow-tooltip />
          <el-table-column prop="impact" label="影响" width="72" />
          <el-table-column label="来源" width="72">
            <template #default="{ row }">
              <el-tag size="small" :type="row.source === 'AI' ? 'info' : 'primary'" effect="plain">
                {{ row.source === 'AI' ? 'AI' : '手动' }}
              </el-tag>
            </template>
          </el-table-column>
        </el-table>
        <el-empty v-else description="暂无关联股票" :image-size="56" />
      </div>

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
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import type { InvestmentEvent, InvestmentEventAiResult } from '@/types'
import { updateInvestmentEvent } from '@/api/investmentEvent'
import { formatDateTime } from '@/utils/format'
import {
  levelLabel,
  levelTagType,
  statusLabel,
  statusTagType,
  aiEvalLabel,
  aiEvalTagType,
  followExpireCell,
} from '@/utils/investmentEvent'

const props = defineProps<{
  modelValue: boolean
  event: InvestmentEvent | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  updated: []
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

/** 是否存在「受影响股票」尚未加入关联（用于一键加入按钮显隐） */
const canSyncAffected = computed(() => {
  const affected = aiResult.value?.affectedStocks || []
  if (!affected.length) return false
  const linked = new Set((props.event?.stocks || []).map((s) => s.stockCode))
  return affected.some((s) => s.code && !linked.has(s.code))
})

const syncingAffected = ref(false)

/** 从 AI 受影响股票一键加入关联（作为手动关联保存，未关联的才加入） */
async function handleSyncAffected() {
  const event = props.event
  if (!event) return
  const affected = aiResult.value?.affectedStocks || []
  const linked = new Set((event.stocks || []).map((s) => s.stockCode))
  const manualCodes = (event.stocks || [])
    .filter((s) => s.source === 'MANUAL')
    .map((s) => ({ stockCode: s.stockCode, stockName: s.stockName || undefined }))
  const added = affected
    .filter((s) => s.code && !linked.has(s.code))
    .map((s) => ({ stockCode: s.code!, stockName: s.name || undefined }))
  if (!added.length) return

  syncingAffected.value = true
  try {
    await updateInvestmentEvent(event.id, {
      stockCodes: [...manualCodes, ...added],
    })
    ElMessage.success(`已关联 ${added.length} 只股票`)
    emit('updated')
  } catch {
    /* 拦截器已提示 */
  } finally {
    syncingAffected.value = false
  }
}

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
  margin-bottom: 8px;
}

.expire-date {
  margin-left: 4px;
  font-size: 12px;
  color: var(--text-secondary, var(--text-tertiary));
}

.event-content {
  white-space: pre-wrap;
  word-break: break-word;
}

.section-title {
  margin: 8px 0 8px;
  font-size: 14px;
  font-weight: 600;
}

.linked-stocks__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.linked-stocks__header .section-title {
  margin-bottom: 8px;
}

.section-table {
  margin-bottom: 8px;
}

.raw-collapse {
  margin-top: 8px;
  border: none;
}

.raw-pre {
  margin: 0;
  padding: 10px 6px;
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
