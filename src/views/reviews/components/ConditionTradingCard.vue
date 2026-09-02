<template>
  <!-- 条件交易：止盈止损/回落卖出/反弹买入 + 移入的 网格交易/股票锁定/金额锁定 -->
  <div class="collapse-card" data-toc-key="conditionTrading">
    <div class="collapse-card__header" @click="toggleSection('conditionTrading')">
      <span class="collapse-card__title">条件交易</span>
      <el-icon class="collapse-card__arrow" :class="{ 'is-expanded': sectionCollapseMap.conditionTrading }">
        <ArrowDown />
      </el-icon>
    </div>
    <el-collapse-transition>
      <div v-show="sectionCollapseMap.conditionTrading" class="collapse-card__body">
        <!-- 止损条件强提示：每只股票必须有撤离条件，未配置止损价时醒目告警 -->
        <el-alert
          v-if="!hasStopLossCondition"
          type="error"
          :closable="false"
          show-icon
          class="condition-trading__stoploss-warning"
          title="该股票未配置止损价，无法进入下一只/完成复盘"
          description="每只股票都必须有撤离条件。请在「止盈止损」页签的「止损」中填写止损价格。"
        />
        <!-- 条件交易类型多选栏：勾选 = 启动，启动类型以页签展示，避免一次性平铺全部字段 -->
        <div class="condition-type-bar">
          <span class="condition-type-bar__label">启动类型：</span>
          <el-checkbox-group v-model="conditionActiveTypes">
            <el-checkbox-button
              v-for="group in conditionTypeGroups"
              :key="group.key"
              :value="group.key"
            >
              {{ group.label }}
            </el-checkbox-button>
          </el-checkbox-group>
        </div>
        <!-- 页签：每个启动类型一个 tab，tab 内展示该类型的配置字段 -->
        <el-tabs v-if="activeConditionGroups.length" v-model="activeConditionTab">
          <el-tab-pane
            v-for="group in activeConditionGroups"
            :key="group.key"
            :name="group.key"
            :label="group.label"
          >
            <!-- 网格交易：推荐参数条（档位/警戒价/38战法/推荐数量，一键填充表单）置于最上方 -->
            <GridRecommendBar v-if="group.key === 'gridTrading'" />
            <!-- 网格交易：冻结当前记录按钮置于表单上方，便于无记录时也能快速记录 -->
            <div v-if="group.key === 'gridTrading'" class="grid-freeze-actions">
              <el-button
                type="primary"
                size="small"
                plain
                @click="recordGridFreezePoint"
              >
                冻结当前记录
              </el-button>
            </div>
            <!-- 网格交易-价格下限低于止损的即时告警（硬性校验的可见反馈） -->
            <el-alert
              v-if="group.key === 'gridTrading' && gridLowerLimitWarning"
              type="error"
              :closable="false"
              show-icon
              class="condition-trading__grid-limit-warning"
              title="价格下限低于止损价"
              description="网格下边界价不得低于止损价，请调整「价格下限」（需 ≥ 止损价格），否则无法进入下一只/完成复盘。"
            />
            <BaseForm
              :fields="group.fields"
              :model="strategyForm"
              :columns="4"
              label-width="100px"
              size="small"
            />
            <!-- 网格交易-冻结点列表：换挡时记录当前价/数量/档位，价格回到该价位可一键恢复（无记录时整体隐藏） -->
            <div
              v-if="group.key === 'gridTrading'
                && Array.isArray(strategyForm.gridFreezePoints)
                && strategyForm.gridFreezePoints.length"
              class="freeze-points"
            >
              <div class="freeze-points__header">
                <span class="freeze-points__title">冻结点</span>
              </div>
              <div class="freeze-points__tip">
                换挡时记录当前基准价/买卖数量/冻结数量/档位，记录后表单参数清空；价格回到该价位可点击「恢复」整组回填；随本股「保存」动作一起落库。
              </div>
              <el-table
                :data="strategyForm.gridFreezePoints"
                size="small"
                border
              >
                <el-table-column label="档位" width="90" align="center">
                  <template #default="{ row }">{{ row.tier || '-' }}</template>
                </el-table-column>
                <el-table-column prop="price" label="基准价" min-width="90" align="center" />
                <el-table-column prop="sellQty" label="卖出量" min-width="90" align="center">
                  <template #default="{ row }">{{ row.sellQty ?? '-' }}</template>
                </el-table-column>
                <el-table-column prop="buyQty" label="买入量" min-width="90" align="center">
                  <template #default="{ row }">{{ row.buyQty ?? '-' }}</template>
                </el-table-column>
                <el-table-column prop="frozenQty" label="冻结量" min-width="90" align="center">
                  <template #default="{ row }">{{ row.frozenQty ?? '-' }}</template>
                </el-table-column>
                <el-table-column label="操作" width="130" align="center">
                  <template #default="{ row, $index }">
                    <el-button
                      size="small"
                      type="primary"
                      text
                      @click="restoreGridFreezePoint(row, $index)"
                    >恢复</el-button>
                    <el-button
                      size="small"
                      type="danger"
                      text
                      @click="removeGridFreezePoint($index)"
                    >删除</el-button>
                  </template>
                </el-table-column>
              </el-table>
            </div>
          </el-tab-pane>
        </el-tabs>
        <!-- 空态：全部类型取消勾选时提示 -->
        <el-empty v-else description="请至少启动一个条件交易类型" :image-size="60" />
      </div>
    </el-collapse-transition>
  </div>
</template>

<script setup>
defineOptions({ name: 'ConditionTradingCard' })

import { computed, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ArrowDown } from '@element-plus/icons-vue'
import { BaseForm } from '@/components/base'
import GridRecommendBar from './GridRecommendBar.vue'
import { usePersonalReviewContext } from '../composables/usePersonalReviewContext'

/** 个人复盘共享上下文 */
const {
  sectionCollapseMap, strategyForm, conditionActiveTypes, conditionTypeGroups,
  currentGridTier, toggleSection,
} = usePersonalReviewContext()

/**
 * 条件交易字段联动显隐（止盈止损组内）：
 * 「止盈」有值（>0）才显示「是否回落卖出」；「是否回落卖出」=是 才显示「回落百分比」。
 * 隐藏字段值由下方 watch 同步清空，避免残留旧值落库。
 */
function isConditionFieldVisible(prop) {
  const hasTakeProfit = Number(strategyForm.takeProfitPrice) > 0
  if (prop === 'isPullbackSell') return hasTakeProfit
  if (prop === 'pullbackSellPercent') return hasTakeProfit && strategyForm.isPullbackSell === 'YES'
  return true
}

/** 启动中的条件交易类型分组（页签渲染用，仅展示多选栏勾选的类型 + 联动可见字段） */
const activeConditionGroups = computed(() =>
  conditionTypeGroups
    .filter((g) => conditionActiveTypes.value.includes(g.key))
    .map((g) => ({ ...g, fields: g.fields.filter((f) => isConditionFieldVisible(f.prop)) }))
)

// 止盈清空时联动清空「是否回落卖出」及其下游「回落百分比」（上游隐藏即视为未启用，不应残留值）
watch(() => strategyForm.takeProfitPrice, (val) => {
  if (!(Number(val) > 0)) {
    strategyForm.isPullbackSell = ''
    strategyForm.pullbackSellPercent = undefined
  }
})

// 「是否回落卖出」非「是」时清空回落百分比
watch(() => strategyForm.isPullbackSell, (val) => {
  if (val !== 'YES') strategyForm.pullbackSellPercent = undefined
})

// 止损是否已配置：止损价 > 0（止盈止损开关已废弃，据此判定撤离条件是否具备）
const hasStopLossCondition = computed(() => Number(strategyForm.stopLossPrice) > 0)

/** 价格下限低于止损的即时告警：网格下边界价不得低于止损价（缺任一项不提示） */
const gridLowerLimitWarning = computed(() => {
  const limit = Number(strategyForm.gridPriceLowerLimit)
  const stop = Number(strategyForm.stopLossPrice)
  return (limit > 0 && stop > 0) && limit < stop
})

/** 当前激活的条件交易页签（默认第一个启动类型） */
const activeConditionTab = ref('')

/**
 * 条件交易类型勾选变化时，若当前激活页签被取消勾选，自动切换到剩余第一个启动类型
 * （全部取消时清空，展示空态提示）
 */
watch(activeConditionGroups, (groups) => {
  if (!groups.length) {
    activeConditionTab.value = ''
    return
  }
  if (!groups.some((g) => g.key === activeConditionTab.value)) {
    activeConditionTab.value = groups[0].key
  }
}, { immediate: true })

/** 「冻结当前记录」：以当前表单网格参数生成一条冻结点记录 */
function recordGridFreezePoint() {
  const price = strategyForm.gridBasePrice
  if (price === undefined || price === null || price === '') {
    ElMessage.warning('请先填写网格基准价，再记录冻结点')
    return
  }
  // tier 优先取表单当前选中的网格档位（用户刚修改的值），
  // 而非 currentGridTier（读后端已保存数据，修改后未保存时仍是旧值）
  const tier = strategyForm.gridTrading || currentGridTier.value || ''
  const fpList = Array.isArray(strategyForm.gridFreezePoints) ? strategyForm.gridFreezePoints : []
  fpList.push({
    price,
    sellQty: strategyForm.gridSellQty,
    buyQty: strategyForm.gridBuyQty,
    frozenQty: strategyForm.gridFrozenQty,
    tier,
    createdAt: new Date().toISOString(),
  })
  strategyForm.gridFreezePoints = fpList
  // 记录后清空表单网格参数（换挡场景：旧参数已存入冻结点，表单留空待填新参数）
  strategyForm.gridBasePrice = undefined
  strategyForm.gridSellQty = undefined
  strategyForm.gridBuyQty = undefined
  strategyForm.gridFrozenQty = undefined
  ElMessage.success('已记录冻结点并清空网格参数，保存后生效')
}

/** 「恢复」某冻结点：整组回填后同时删除该记录（恢复即消费，避免重复恢复） */
function restoreGridFreezePoint(fp, index) {
  strategyForm.gridBasePrice = fp.price
  strategyForm.gridSellQty = fp.sellQty
  strategyForm.gridBuyQty = fp.buyQty
  strategyForm.gridFrozenQty = fp.frozenQty
  const fpList = Array.isArray(strategyForm.gridFreezePoints)
    ? strategyForm.gridFreezePoints.slice()
    : []
  fpList.splice(index, 1)
  strategyForm.gridFreezePoints = fpList
  ElMessage.success('已恢复该冻结点的网格参数，并移除该条记录')
}

/** 「删除」某冻结点：二次确认后移除 */
async function removeGridFreezePoint(index) {
  try {
    await ElMessageBox.confirm('确定删除该冻结点记录吗？', '删除确认', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    })
  } catch {
    return // 用户取消
  }
  const fpList = Array.isArray(strategyForm.gridFreezePoints)
    ? strategyForm.gridFreezePoints.slice()
    : []
  fpList.splice(index, 1)
  strategyForm.gridFreezePoints = fpList
  ElMessage.success('已删除该冻结点')
}
</script>

<style scoped>
@import './collapseCard.css';

/* ===== 条件交易：类型多选栏 + 页签 ===== */
.condition-type-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 8px;
  padding: 6px 8px;
  background: var(--el-fill-color-lighter);
  border-radius: 6px;
}

.condition-type-bar__label {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}

/* 页签表单区留白，与多选栏视觉分层 */
.condition-type-bar + .el-tabs {
  margin-top: 4px;
}

/* 止损条件强提示条：醒目红色告警 */
.condition-trading__stoploss-warning {
  margin-bottom: 8px;
}

/* 网格价格下限低于止损即时告警：与止损告警同级醒目程度 */
.condition-trading__grid-limit-warning {
  margin-bottom: 8px;
}

/* ===== 网格交易-冻结点 ===== */
/* 冻结当前记录按钮行：置于表单上方靠右，脱离冻结点区块以便无记录时可点 */
.grid-freeze-actions {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 8px;
}

.freeze-points {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px dashed var(--el-border-color-lighter);
}

.freeze-points__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.freeze-points__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.freeze-points__tip {
  margin-bottom: 6px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color-lighter);
  border-radius: 4px;
  padding: 6px 10px;
}
</style>
