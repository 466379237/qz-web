<!--
 * 持仓信息（持股数量三类口径）
 * 基数（stock_baselines）/ 做T数（未完成做T动态推导）/ 实际持仓（快照口径）分别展示，
 * 存在做T数时条件渲染「做T持股」列表，支持单条/批量把做T数转为基数。
-->
<template>
  <div class="panel-section">
    <div class="section-header">
      <span class="section-title">持仓信息</span>
      <el-button link type="primary" @click="expanded = !expanded">
        <el-icon><ArrowUp v-if="expanded" /><ArrowDown v-else /></el-icon>
      </el-button>
    </div>

    <div v-show="expanded" v-loading="loading" class="section-content">
      <div class="info-grid">
        <!-- 基数：长期持有的基准数量 -->
        <div class="info-item">
          <span class="label">{{ SHARE_QUANTITY_LABEL.baseline }}</span>
          <span class="value">{{ baseQty == null ? '-' : `${baseQty} 股` }}</span>
          <span class="meta">{{ baselineMeta }}</span>
        </div>
        <!-- 做T数：正T剩余 − 反T待回买（带符号） -->
        <div class="info-item">
          <span class="label">{{ SHARE_QUANTITY_LABEL.dotQty }}</span>
          <span class="value" :class="dotQtyClass">{{ formatSigned(dotQty) }} 股</span>
          <span class="meta">正T +{{ dotBuyQty }} / 反T -{{ dotSellQty }}</span>
        </div>
        <!-- 实际持仓：快照/股池口径，仅展示不参与基数与做T数计算 -->
        <div class="info-item">
          <span class="label">{{ SHARE_QUANTITY_LABEL.holdingQty }}</span>
          <span class="value">{{ detail?.holdingQuantity || 0 }} 股</span>
        </div>
        <div class="info-item">
          <span class="label">成本价</span>
          <span class="value">¥{{ formatPrice(detail?.avgCostPrice || 0, stockCode) }}</span>
        </div>
        <div class="info-item">
          <span class="label">现价</span>
          <span class="value">¥{{ formatPrice(detail?.latestPrice || 0, stockCode) }}</span>
        </div>
        <div class="info-item">
          <span class="label">市值</span>
          <span class="value">{{ formatMoney(detail?.marketValue || 0) }}</span>
        </div>
        <div v-if="detail?.currentRound" class="info-item">
          <span class="label">当前轮次</span>
          <span class="value">第 {{ detail.currentRound.roundNumber }} 轮</span>
        </div>
        <div v-if="detail?.currentRound" class="info-item">
          <span class="label">开仓时间</span>
          <span class="value">{{ formatDate(detail.currentRound.openDate) }}</span>
        </div>
        <div class="info-item">
          <span class="label">股票来源</span>
          <span class="value">{{ stockSourceLabel }}</span>
        </div>
      </div>

      <!-- 条件渲染：仅当存在未转基数的做T条目时展示 -->
      <div v-if="dotItems.length" class="dot-section">
        <div class="dot-section__header">
          <span class="dot-section__title">
            {{ SHARE_QUANTITY_LABEL.dotSectionTitle }}（{{ dotItems.length }} 条）
          </span>
        </div>
        <DoTHoldingsPanel
          :items="dotItems"
          :loading="loading"
          :converting="converting"
          :stock-code="stockCode"
          :base-qty="baseQty"
          @convert="handleConvert"
          @view="(id) => emit('view-dot', id)"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
defineOptions({ name: 'ShareQuantitySection' })

import { computed, onMounted, ref, watch } from 'vue'
import { ArrowUp, ArrowDown } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { formatMoney, formatPrice } from '@/utils/format'
import { convertDoTToBaseline, getShareQuantity } from '@/api/buyPlan'
import { BASELINE_SOURCE_LABEL, SHARE_QUANTITY_LABEL } from '@/constants/buyPlan'
import type { StockShareQuantity } from '@/types'
import DoTHoldingsPanel from './DoTHoldingsPanel.vue'

const props = defineProps<{
  stockCode: string
  /** 持仓详情原始对象（价格/轮次等展示字段） */
  detail: any
  stockSourceLabel: string
  /** 父页面递增该值可触发重新加载（做T抽屉变更后） */
  refreshToken?: number
}>()

const emit = defineEmits<{
  converted: []
  'view-dot': [recordId: number]
}>()

const expanded = ref(true)
const loading = ref(false)
const converting = ref(false)
const shareQty = ref<StockShareQuantity | null>(null)

const baseQty = computed<number | null>(() => shareQty.value?.baseline?.baselineQty ?? null)
const dotBuyQty = computed(() => shareQty.value?.dotBuyQty ?? 0)
const dotSellQty = computed(() => shareQty.value?.dotSellQty ?? 0)
const dotQty = computed(() => shareQty.value?.dotQty ?? 0)
const dotItems = computed(() => shareQty.value?.items ?? [])
/** 做T数涨跌配色：正T为临时增持（红），反T为待回买（绿），0 不强调 */
const dotQtyClass = computed(() => (dotQty.value > 0 ? 'up' : dotQty.value < 0 ? 'down' : ''))

/** 基数补充说明：来源 / 余额 / 生效日期 */
const baselineMeta = computed(() => {
  const baseline = shareQty.value?.baseline
  if (!baseline) return '尚未建立（首次成交或手动设置后生效）'
  const source = BASELINE_SOURCE_LABEL[baseline.baselineSource] || baseline.baselineSource
  return `余额 ${baseline.baselineShareBalance} 股 · ${source} · ${baseline.baselineTradeDate}`
})

function formatSigned(value: number): string {
  return `${value > 0 ? '+' : ''}${value}`
}

/** 格式化日期（沿用原持仓信息的展示口径） */
function formatDate(dateStr?: string) {
  if (!dateStr) return '-'
  const date = new Date(dateStr)
  return date.toLocaleString('zh-CN', {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  })
}

async function load() {
  if (!props.stockCode) return
  loading.value = true
  try {
    const res = await getShareQuantity(props.stockCode)
    shareQty.value = res.code === 0 ? res.data : null
  } catch {
    // 请求层已统一提示，失败保持空态，不影响持仓详情主体展示
    shareQty.value = null
  } finally {
    loading.value = false
  }
}

/** 做T数转基数（单条/批量；正T加基数、反T减基数由后端统一计算） */
async function handleConvert(recordIds: number[]) {
  if (!recordIds.length || converting.value) return
  converting.value = true
  try {
    const res = await convertDoTToBaseline({ stockCode: props.stockCode, recordIds })
    if (res.code !== 0) {
      ElMessage.warning(res.message || '转换失败')
      return
    }
    ElMessage.success(`已转为基数，当前基数 ${res.data.baseline.baselineQty} 股`)
    await load()
    emit('converted')
  } catch {
    // 网络/鉴权错误由 request 拦截器提示
  } finally {
    converting.value = false
  }
}

watch(() => [props.stockCode, props.refreshToken], load)
onMounted(load)
</script>

<style scoped>
.panel-section {
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 10px;
  background: #fff;
  cursor: pointer;
  transition: background 0.2s ease;
}

.section-header:hover {
  background: #fafafa;
}

.section-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.section-content {
  padding: 10px;
}

.info-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 8px;
}

.info-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 6px;
  background: var(--el-fill-color-lighter);
  border-radius: 6px;
  transition: background 0.2s ease;
}

.info-item:hover {
  background: var(--el-fill-color);
}

.info-item .label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  font-weight: 500;
}

.info-item .value {
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.info-item .meta {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.dot-section {
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px dashed var(--el-border-color-lighter);
}

.dot-section__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}

.dot-section__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.up { color: var(--rise); font-weight: 600; }
.down { color: var(--fall); font-weight: 600; }
</style>
