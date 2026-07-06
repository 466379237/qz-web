<!--
 * 持仓详情页面
 * 显示单只股票的持仓信息、交易记录、盈利情况
-->
<template>
  <div class="holding-detail">
    <!-- 顶部操作栏 -->
    <div class="page-header">
      <el-button @click="goBack" :icon="ArrowLeft">返回</el-button>
      <h2 class="page-title">{{ stockName }} ({{ stockCode }})</h2>
    </div>

    <div v-loading="loading">
      <!-- 盈利信息卡片 -->
      <div class="stats-grid">
        <StatCard 
          title="当前盈利" 
          :value="formatMoney(detail?.unrealizedPnl || 0)" 
          :change="formatPercent(detail?.pnlRatio || 0)"
          :change-type="(detail?.unrealizedPnl || 0) >= 0 ? 'up' : 'down'"
          :loading="loading" 
        />
        <StatCard 
          title="最高盈利" 
          :value="formatMoney(detail?.highestProfit || 0)" 
          change="本轮最高" 
          :loading="loading" 
        />
        <StatCard 
          title="当前跌落" 
          :value="formatPercent(detail?.currentDrawdown || 0)" 
          change="从最高点"
          change-type="down"
          :loading="loading" 
        />
      </div>

      <!-- 持仓基础信息 -->
      <div class="info-card">
        <h3 class="card-title">持仓信息</h3>
        <div class="info-grid">
          <div class="info-item">
            <span class="label">持仓数量</span>
            <span class="value">{{ detail?.holdingQuantity || 0 }} 股</span>
          </div>
          <div class="info-item">
            <span class="label">成本价</span>
            <span class="value">{{ formatMoney(detail?.avgCostPrice || 0) }}</span>
          </div>
          <div class="info-item">
            <span class="label">现价</span>
            <span class="value">{{ formatMoney(detail?.latestPrice || 0) }}</span>
          </div>
          <div class="info-item">
            <span class="label">市值</span>
            <span class="value">{{ formatMoney(detail?.marketValue || 0) }}</span>
          </div>
          <div class="info-item" v-if="detail?.currentRound">
            <span class="label">当前轮次</span>
            <span class="value">第 {{ detail.currentRound.roundNumber }} 轮</span>
          </div>
          <div class="info-item" v-if="detail?.currentRound">
            <span class="label">开仓时间</span>
            <span class="value">{{ formatDate(detail.currentRound.openDate) }}</span>
          </div>
        </div>
      </div>

      <!-- 交易记录 -->
      <div class="info-card">
        <h3 class="card-title">交易记录</h3>
        <el-table :data="trades" stripe style="width: 100%">
          <el-table-column prop="tradeTime" label="时间" width="180">
            <template #default="{ row }">{{ formatDate(row.tradeTime) }}</template>
          </el-table-column>
          <el-table-column prop="tradeType" label="方向" width="100">
            <template #default="{ row }">
              <el-tag :type="row.tradeType === 'BUY' ? 'success' : 'danger'">
                {{ row.tradeType === 'BUY' ? '买入' : '卖出' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="quantity" label="数量" width="100" align="right">
            <template #default="{ row }">{{ row.quantity }} 股</template>
          </el-table-column>
          <el-table-column prop="price" label="价格" width="120" align="right">
            <template #default="{ row }">{{ formatMoney(row.price) }}</template>
          </el-table-column>
          <el-table-column prop="amount" label="金额" width="140" align="right">
            <template #default="{ row }">{{ formatMoney(row.amount) }}</template>
          </el-table-column>
        </el-table>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft } from '@element-plus/icons-vue'
import { getHoldingDetail } from '@/api/holding'
import { formatMoney, formatPercent } from '@/utils/format'
import StatCard from '@/views/dashboard/StatCard.vue'

const route = useRoute()
const router = useRouter()

const loading = ref(true)
const detail = ref<any>(null)
const trades = ref<any[]>([])
const stockCode = route.params.stockCode as string
const stockName = ref('')

/** 返回上一页 */
function goBack() {
  router.push({ name: 'Dashboard' })
}

/** 格式化日期 */
function formatDate(dateStr: string) {
  if (!dateStr) return '-'
  const date = new Date(dateStr)
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

/** 加载持仓详情数据 */
async function loadDetail() {
  loading.value = true
  try {
    const res = await getHoldingDetail(stockCode)
    detail.value = res.data
    stockName.value = res.data.stockName || ''
    trades.value = res.data.trades || []
  } catch (error) {
    console.error('加载持仓详情失败:', error)
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  loadDetail()
})
</script>

<style scoped>
.holding-detail {
  padding: 20px;
}

.page-header {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 24px;
}

.page-title {
  font-size: 20px;
  font-weight: 600;
  margin: 0;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
  margin-bottom: 24px;
}

.info-card {
  background: var(--bg-card);
  border-radius: var(--radius);
  border: 1px solid var(--border);
  padding: 20px;
  margin-bottom: 20px;
}

.card-title {
  font-size: 16px;
  font-weight: 500;
  margin: 0 0 16px 0;
}

.info-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
}

.info-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.info-item .label {
  font-size: 13px;
  color: var(--text-secondary);
}

.info-item .value {
  font-size: 15px;
  font-weight: 500;
}
</style>
