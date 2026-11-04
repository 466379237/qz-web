<template>
  <section v-if="visible" class="dot-chat-card" :class="`dot-chat-card--${cardState}`">
    <!-- 头部：来源原文 -->
    <header class="dot-chat-card__head">
      <span class="dot-chat-card__title">
        <el-icon :size="14"><Tickets /></el-icon>
        做T 登记
      </span>
      <span v-if="sourceText" class="dot-chat-card__source">{{ sourceText }}</span>
      <button class="dot-chat-card__close" title="收起" @click="emit('dismiss')">×</button>
    </header>

    <!-- 已记录态（批量） -->
    <div v-if="cardState === 'done' && isBatch && batchResult" class="dot-chat-card__done">
      <div class="dot-chat-card__done-line">
        已登记 {{ batchResult.total }} 笔：{{ records[0]?.stockName }}（{{ records[0]?.stockCode }}）
        {{ directionLabel }}
      </div>
      <div class="dot-chat-card__done-line dot-chat-card__done-line--dim">
        本次新建 {{ batchResult.created }} 笔<template v-if="batchResult.duplicated">（均已存在，未重复登记）</template>
      </div>
      <div class="dot-chat-card__actions">
        <el-button size="small" type="primary" @click="goRecords">前往做T记录</el-button>
        <el-button size="small" @click="emit('dismiss')">完成</el-button>
      </div>
    </div>

    <!-- 已记录态（单笔） -->
    <div v-else-if="cardState === 'done' && recorded" class="dot-chat-card__done">
      <div class="dot-chat-card__done-line">
        已登记：{{ recorded.record?.stockName }}（{{ recorded.record?.stockCode }}）
        {{ directionLabel }} {{ recorded.record?.openQty }} 股 @ {{ recorded.record?.openPrice }}
      </div>
      <div class="dot-chat-card__done-line dot-chat-card__done-line--dim">
        不亏回买价 {{ fmt(recorded.record?.breakevenClosePrice) }} · 目标回买价
        {{ fmt(recorded.record?.targetClosePrice) }}
      </div>
      <div class="dot-chat-card__actions">
        <el-button size="small" type="primary" @click="goRecords">前往做T记录</el-button>
        <el-button size="small" @click="emit('dismiss')">完成</el-button>
      </div>
    </div>

    <!-- 已取消态 -->
    <div v-else-if="cardState === 'cancelled'" class="dot-chat-card__cancelled">
      <span>已取消，未登记任何记录</span>
      <el-button link size="small" @click="emit('dismiss')">关闭</el-button>
    </div>

    <!-- 追问态：一次只问一个 -->
    <div v-else-if="cardState === 'missing' && draft" class="dot-chat-card__missing">
      <div class="dot-chat-card__question">{{ missing?.question || '请补充做T 信息' }}</div>
      <div v-if="candidates.length" class="dot-chat-card__candidates">
        <el-button
          v-for="c in candidates"
          :key="c.code"
          size="small"
          round
          :disabled="busy"
          @click="emit('pick-candidate', c)"
        >{{ c.name }}（{{ c.code }}）</el-button>
      </div>
      <div class="dot-chat-card__hint">也可以直接在输入框里回答（如「600股」「12.26」）</div>
    </div>

    <!-- 预览态 / 确认态（批量：一句话多笔） -->
    <div
      v-else-if="(cardState === 'ready' || cardState === 'confirming' || cardState === 'previewing') && isBatch"
      class="dot-chat-card__form"
    >
      <DoTChatBatchTable
        :records="records"
        :preview="batchPreview"
        :busy="busy"
        :over-limit="overLimit"
        :limit="limit"
        @update-record="(index: number, patch: Partial<DoTChatDraft>) => emit('update-record', index, patch)"
        @remove-record="(index: number) => emit('remove-record', index)"
      />
      <div class="dot-chat-card__actions">
        <el-button size="small" :loading="cardState === 'previewing'" :disabled="busy" @click="emit('retry')">
          重新算价
        </el-button>
        <el-button
          size="small"
          type="primary"
          :loading="cardState === 'confirming'"
          :disabled="busy || !canConfirmBatch"
          @click="emit('confirm')"
        >
          确认记录
        </el-button>
        <el-button size="small" :disabled="busy" @click="emit('cancel')">取消</el-button>
      </div>
      <div class="dot-chat-card__hint">确认后一次性写入这批记录（任一笔失败整批回滚）；取消不落库</div>
    </div>

    <!-- 预览态 / 确认态（单笔，保持原交互） -->
    <div v-else-if="(cardState === 'ready' || cardState === 'confirming' || cardState === 'previewing') && draft" class="dot-chat-card__form">
      <el-alert
        v-if="preview && !preview.feasible"
        class="dot-chat-card__alert"
        type="warning"
        :closable="false"
        :title="preview.reason || '当前方案不可行'"
        show-icon
      />

      <div class="dot-chat-card__grid">
        <div class="dot-chat-card__field dot-chat-card__field--full">
          <span class="dot-chat-card__label">标的</span>
          <span class="dot-chat-card__value">
            {{ draft.stockName || '未命名' }}（{{ draft.stockCode || '待补充' }}）
          </span>
        </div>
        <div class="dot-chat-card__field">
          <span class="dot-chat-card__label">方向</span>
          <el-tag size="small" :type="draft.direction === 'SELL_FIRST' ? 'warning' : 'success'">
            {{ directionLabel }}
          </el-tag>
        </div>
        <div class="dot-chat-card__field">
          <span class="dot-chat-card__label">{{ priceLabel }}</span>
          <el-input-number
            :model-value="draft.openPrice ?? undefined"
            size="small"
            :precision="2"
            :step="0.01"
            :min="0.01"
            :max="9999"
            :disabled="busy"
            controls-position="right"
            class="dot-chat-card__num"
            @update:model-value="onPriceChange"
          />
        </div>
        <div class="dot-chat-card__field">
          <span class="dot-chat-card__label">数量（股）</span>
          <el-input-number
            :model-value="draft.openQty ?? undefined"
            size="small"
            :precision="0"
            :step="100"
            :min="100"
            :max="1000000"
            :disabled="busy"
            controls-position="right"
            class="dot-chat-card__num"
            @update:model-value="onQtyChange"
          />
        </div>
        <div class="dot-chat-card__field">
          <span class="dot-chat-card__label">成交时间</span>
          <el-input
            :model-value="timeText"
            size="small"
            placeholder="HH:mm"
            :disabled="busy"
            class="dot-chat-card__num"
            @change="onTimeChange"
          />
        </div>
        <div class="dot-chat-card__field">
          <span class="dot-chat-card__label">首腿费用</span>
          <span class="dot-chat-card__value">{{ preview?.feasible ? `¥${fmt(preview.openFee?.total)}` : '—' }}</span>
        </div>
        <div class="dot-chat-card__field">
          <span class="dot-chat-card__label">不亏回买价</span>
          <span class="dot-chat-card__value dot-chat-card__value--strong">
            {{ preview?.feasible ? fmt(preview?.breakevenClosePrice) : '—' }}
          </span>
        </div>
        <div class="dot-chat-card__field">
          <span class="dot-chat-card__label">目标回买价</span>
          <span class="dot-chat-card__value dot-chat-card__value--strong">
            {{ preview?.feasible ? fmt(preview?.targetClosePrice) : '—' }}
          </span>
        </div>
      </div>

      <div class="dot-chat-card__actions">
        <el-button size="small" :loading="cardState === 'previewing'" :disabled="busy" @click="emit('retry')">
          重新算价
        </el-button>
        <el-button
          size="small"
          type="primary"
          :loading="cardState === 'confirming'"
          :disabled="busy || !canConfirm"
          @click="emit('confirm')"
        >
          确认记录
        </el-button>
        <el-button size="small" :disabled="busy" @click="emit('cancel')">取消</el-button>
      </div>
      <div class="dot-chat-card__hint">确认后才写入做T 记录；取消不落库</div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { Tickets } from '@element-plus/icons-vue'
import DoTChatBatchTable from '@/components/chat/DoTChatBatchTable.vue'
import type {
  DoTChatBatchCreateResult,
  DoTChatBatchPreviewResult,
  DoTChatCandidate,
  DoTChatDraft,
  DoTChatMissing,
  DoTChatPreviewResult,
  DoTRecordDetail,
} from '@/types/doT'

/**
 * 做T 聊天确认卡片（P1）
 * 展示解析/预览结果；价格、数量、成交时间可改并重新算价；
 * 「确认记录」才落库（与表单同一接口同一算价），「取消」不落库。
 */
defineOptions({ name: 'DoTChatCard' })

const props = defineProps<{
  /** 卡片状态机状态（idle 时不渲染） */
  cardState: 'idle' | 'missing' | 'previewing' | 'ready' | 'confirming' | 'done' | 'cancelled'
  draft: DoTChatDraft | null
  preview: DoTChatPreviewResult | null
  missing: DoTChatMissing | null
  candidates: DoTChatCandidate[]
  recorded: DoTRecordDetail | null
  /** 一句话多笔：全部草稿（单笔时长度为 1） */
  records: DoTChatDraft[]
  /** 批量预览（含逐行可行性与合计） */
  batchPreview: DoTChatBatchPreviewResult | null
  /** 批量确认结果（已登记 N 笔） */
  batchResult: DoTChatBatchCreateResult | null
  /** 是否多笔形态 */
  isBatch: boolean
  /** 行数超上限 */
  overLimit: boolean
  limit: number
  sourceText: string
  busy: boolean
}>()

const emit = defineEmits<{
  (e: 'confirm'): void
  (e: 'cancel'): void
  (e: 'dismiss'): void
  (e: 'retry'): void
  (e: 'pick-candidate', candidate: DoTChatCandidate): void
  (e: 'update-draft', patch: Partial<DoTChatDraft>): void
  (e: 'update-record', index: number, patch: Partial<DoTChatDraft>): void
  (e: 'remove-record', index: number): void
}>()

const router = useRouter()

const visible = computed(() => props.cardState !== 'idle')

const directionLabel = computed(() => (props.draft?.direction === 'BUY_FIRST' ? '正T（先买后卖）' : '反T（先卖后买）'))
const priceLabel = computed(() => (props.draft?.direction === 'BUY_FIRST' ? '买入价' : '卖出价'))

/** 草稿完整 + 预览可行才能确认 */
const canConfirm = computed(() => {
  const d = props.draft
  return Boolean(props.preview?.feasible && d?.stockCode && d.direction && d.openPrice && d.openQty)
})

/** 批量：全部行可行且不超上限才能确认（任一行不可行即禁止） */
const canConfirmBatch = computed(() => Boolean(props.batchPreview?.feasible && !props.overLimit))

function fmt(v: number | null | undefined): string {
  return v == null ? '—' : Number(v).toFixed(2)
}

/** 成交时间展示成 HH:mm，编辑时拼回完整时间（日期取当天，与解析口径一致） */
const timeText = computed(() => {
  const t = props.draft?.openTime
  return t ? t.slice(11, 16) : ''
})

function onPriceChange(v: number | undefined) {
  emit('update-draft', { openPrice: v ?? null })
}
function onQtyChange(v: number | undefined) {
  emit('update-draft', { openQty: v ?? null })
}
function onTimeChange(v: string) {
  const m = String(v || '').trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/)
  if (!m) return
  const h = Number(m[1])
  const min = Number(m[2])
  if (h < 0 || h > 23 || min < 0 || min > 59) return
  const pad = (n: number) => String(n).padStart(2, '0')
  const day = new Date()
  const dateKey = `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`
  emit('update-draft', { openTime: `${dateKey} ${pad(h)}:${pad(min)}:${m[3] || '00'}` })
}

function goRecords() {
  router.push('/records/do-t')
  emit('dismiss')
}
</script>

<style scoped>
.dot-chat-card {
  margin: 8px 12px;
  padding: 10px 12px;
  border: 1px solid #d9e5ff;
  border-radius: 10px;
  background: #f7faff;
  flex-shrink: 0;
}
.dot-chat-card__head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}
.dot-chat-card__title {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  font-weight: 600;
  color: #2f6bff;
}
.dot-chat-card__source {
  flex: 1;
  font-size: 11px;
  color: #8a93a6;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dot-chat-card__close {
  border: none;
  background: transparent;
  color: #a6aebd;
  cursor: pointer;
  font-size: 14px;
  line-height: 1;
  padding: 0 2px;
}
.dot-chat-card__close:hover {
  color: #d9534f;
}

.dot-chat-card__question {
  font-size: 13px;
  color: #2b3244;
  margin-bottom: 8px;
}
.dot-chat-card__candidates {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 6px;
}
.dot-chat-card__hint {
  font-size: 11px;
  color: #b9bfca;
}

.dot-chat-card__grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px 10px;
  margin: 4px 0 8px;
}
.dot-chat-card__field--full {
  grid-column: 1 / -1;
}
.dot-chat-card__field {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.dot-chat-card__label {
  font-size: 12px;
  color: #8a93a6;
  white-space: nowrap;
}
.dot-chat-card__value {
  font-size: 12px;
  color: #2b3244;
  text-align: right;
}
.dot-chat-card__value--strong {
  font-weight: 600;
  color: #d48806;
}
.dot-chat-card__num {
  width: 110px;
}
.dot-chat-card__alert {
  margin-bottom: 6px;
}
.dot-chat-card__alert :deep(.el-alert__title) {
  font-size: 12px;
}

.dot-chat-card__actions {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
  margin-top: 6px;
}

.dot-chat-card__done-line {
  font-size: 13px;
  color: #2b3244;
  margin-bottom: 4px;
}
.dot-chat-card__done-line--dim {
  font-size: 12px;
  color: #8a93a6;
}
.dot-chat-card__cancelled {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  color: #8a93a6;
}
</style>
