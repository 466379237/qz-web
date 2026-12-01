<template>
  <!-- 条件交易：止盈止损/回落卖出/反弹买入 + 移入的 网格交易/股票锁定/金额锁定 -->
  <!-- embedded：挂在「条件单」卡片里当二级区块用，不再自成一张卡（原来独立的「条件交易」卡已下线） -->
  <div
    :class="embedded ? 'condition-trading-embedded' : 'collapse-card'"
    data-toc-key="conditionTrading"
  >
    <div v-if="embedded" class="condition-trading-embedded__head" @click="toggleSection('conditionTrading')">
      <span class="condition-trading-embedded__title">条件交易配置（止盈止损 / 网格 / 锁定）</span>
      <el-icon class="collapse-card__arrow" :class="{ 'is-expanded': sectionCollapseMap.conditionTrading }">
        <ArrowDown />
      </el-icon>
    </div>
    <div v-else class="collapse-card__header" @click="toggleSection('conditionTrading')">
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
            <!-- 止盈止损：一键填充条（止损来源单选：警戒线/撤离线/MA8/自定义 + 预估亏损 + 委托数量=持仓数）置于表单上方 -->
            <StopLossQuickBar v-if="group.key === 'stopProfitLoss'" />
            <!-- 止盈止损-现价已跌破止损价的即时告警：旧止损价已触发失效，需重新设定撤离条件 -->
            <el-alert
              v-if="group.key === 'stopProfitLoss' && gridPriceBrokenInfo?.belowStop"
              type="warning"
              :closable="false"
              show-icon
              class="condition-trading__stoploss-warning"
              :title="`现价 ${formatPrice(gridPriceBrokenInfo.close, currentHolding?.stockCode)} 已跌破止损价 ${formatPrice(gridPriceBrokenInfo.stop, currentHolding?.stockCode)}`"
              description="旧止损价已触发失效，请重新设定「止损价」作为撤离条件。"
            />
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
            <!-- 网格交易-下次买入价与止损价间距不足 1% 的即时告警（硬性校验的可见反馈） -->
            <el-alert
              v-if="group.key === 'gridTrading' && gridNextBuyStopTooClose?.tooClose"
              type="error"
              :closable="false"
              show-icon
              class="condition-trading__next-buy-too-close-warning"
              title="下次买入价与止损价间距不足1%，无法提交"
              :description="`下次买入价与止损价仅相差 ${Number(gridNextBuyStopTooClose.gapPct).toFixed(1)}%（不足止损价的 1%），买入后极易立刻触发止损。请调大「跌(%)」或调整「基准价」，使下次买入价远离止损价至少 1%，否则无法进入下一只/完成复盘。`"
            />
            <!-- 盈利+网格交易未填冻结数量的即时告警：冻结底仓保证继续做 T 扩大盈利（硬性校验的可见反馈） -->
            <el-alert
              v-if="group.key === 'gridTrading' && gridFrozenRuleActive && !gridFrozenQtyValid"
              type="error"
              :closable="false"
              show-icon
              class="condition-trading__grid-frozen-warning"
              title="盈利持仓网格交易未填写冻结数量"
              description="该股票处于盈利模式且已启动网格交易，必须填写「冻结数量」以冻结底仓、保证继续做 T 获取更大盈利，否则无法进入下一只/完成复盘。"
            />
            <!-- 网格交易-现价已跌破网格价格下限的即时告警：价格已离开网格区间，旧基准价失效需重设 -->
            <el-alert
              v-if="group.key === 'gridTrading' && gridPriceBrokenInfo?.belowLimit"
              type="warning"
              :closable="false"
              show-icon
              class="condition-trading__grid-limit-warning"
              :title="`现价 ${formatPrice(gridPriceBrokenInfo.close, currentHolding?.stockCode)} 已跌破网格价格下限 ${formatPrice(gridPriceBrokenInfo.limit, currentHolding?.stockCode)}`"
              description="价格已离开网格区间，旧基准价失效，请重新设定「基准价」与「价格下限」。"
            />
            <!-- 网格交易-启动网格但未填基准价的即时告警：基准价是网格锚点（跌破下限置空后需重设），硬性校验的可见反馈 -->
            <el-alert
              v-if="group.key === 'gridTrading' && gridBasePriceMissing"
              type="error"
              :closable="false"
              show-icon
              class="condition-trading__grid-frozen-warning"
              title="网格交易未填写基准价"
              description="基准价是网格买卖价的计算锚点（现价跌破网格价格下限后会被置空），必须重新填写「基准价」，否则无法进入下一只/完成复盘。"
            />
            <!-- 冻结股票已上涨的即时告警：持仓全部冻结且现价涨过基准价，需更新网格基准价跟进获利（硬性校验的可见反馈） -->
            <el-alert
              v-if="group.key === 'gridTrading' && gridFrozenRisen && !gridFrozenRisenRequired"
              type="error"
              :closable="false"
              show-icon
              class="condition-trading__grid-frozen-risen-warning"
              title="冻结股票已上涨，需更新网格基准价"
              description="该股票持仓已全部冻结且价格已上涨超过网格基准价，必须更新「基准价」（建议 = 现价）以跟进获利，并清除旧冻结点，否则无法进入下一只/完成复盘。"
            />
            <BaseForm
              :fields="group.fields"
              :model="strategyForm"
              :columns="4"
              label-width="100px"
              size="small"
            />
            <!-- 网格交易-下次买入价提示条：买入价在止损价上方但低于「止损价再高一个涨档」的安全线才提示贴近；买入价低于止损价时按同一涨档阈值判定是否过近（刚卖就买风险），间距足够则中性展示 -->
            <div
              v-if="group.key === 'gridTrading' && gridNextBuyInfo"
              class="condition-trading__next-buy"
            >
              <div class="condition-trading__next-buy-head">
                <span class="condition-trading__next-buy-label">下次买入价：</span>
                <span class="condition-trading__next-buy-price">{{ gridNextBuyInfo.nextBuy }}</span>
                <template v-if="gridNextBuyInfo.stop > 0">
                  <span class="condition-trading__next-buy-label">止损价：</span>
                  <span class="condition-trading__next-buy-stop">{{ formatGridStop(gridNextBuyInfo.stop) }}</span>
                </template>
              </div>
              <el-alert
                v-if="gridNextBuyInfo.near !== null"
                :type="gridNextBuyInfo.near ? 'warning' : 'info'"
                :closable="false"
                show-icon
                class="condition-trading__next-buy-compare"
                :title="nextBuyAlertTitle"
                :description="nextBuyCompareDesc"
              />
              <!-- 贴近/低于止损价且过近时提供「规避」快捷操作：冻结持仓数量 + 跌档调小到满足安全线的最大安全整数档（间距足够的低于止损价不显示；置于 alert 外，避免 default 插槽覆盖 description） -->
              <el-button
                v-if="gridNextBuyInfo.near"
                type="warning"
                size="small"
                plain
                class="condition-trading__next-buy-avoid"
                @click="handleGridAvoid"
              >
                规避
              </el-button>
            </div>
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
                <el-table-column prop="price" label="基准价" min-width="90" align="center">
                  <template #default="{ row }">{{ formatPrice(row.price, currentHolding?.stockCode) }}</template>
                </el-table-column>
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

/** embedded=true：作为「条件单」卡片的内嵌区块渲染（无独立卡片外框与标题栏） */
defineProps({ embedded: { type: Boolean, default: false } })

import { computed, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ArrowDown } from '@element-plus/icons-vue'
import { BaseForm } from '@/components/base'
import GridRecommendBar from './GridRecommendBar.vue'
import StopLossQuickBar from './StopLossQuickBar.vue'
import { mergeGridTradingValue, calcGridNextBuyGap } from '@/utils/gridTradingDict'
import { getPriceDigits, formatPrice } from '@/utils/format'
import { usePersonalReviewContext } from '../composables/usePersonalReviewContext'

/** 个人复盘共享上下文 */
const {
  sectionCollapseMap, strategyForm, conditionActiveTypes, conditionTypeGroups,
  currentGridTier, currentHolding, toggleSection,
  gridFrozenRuleActive, gridFrozenQtyValid,
  gridFrozenRisen, gridFrozenRisenRequired,
  gridPriceBrokenInfo,
  gridNextBuyStopTooClose,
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

/** 价格类字段（输入精度按证券类型动态：股票 2 位 / ETF·转债 3 位），其余字段保持常量自身精度 */
const PRICE_FIELD_PROPS = [
  'takeProfitPrice', 'stopLossPrice', 'pullbackSellPeak',
  'bounceBuyLow', 'gridBasePrice', 'gridPriceLowerLimit',
]

/** 启动中的条件交易类型分组（页签渲染用，仅展示多选栏勾选的类型 + 联动可见字段）
 *  价格字段的 precision 在此按当前持仓的证券类型覆盖，避免股票仍按 3 位录入 */
const activeConditionGroups = computed(() => {
  const digits = getPriceDigits(currentHolding.value?.stockCode)
  return conditionTypeGroups
    .filter((g) => conditionActiveTypes.value.includes(g.key))
    .map((g) => ({
      ...g,
      fields: g.fields
        .filter((f) => isConditionFieldVisible(f.prop))
        .map((f) => (PRICE_FIELD_PROPS.includes(f.prop) ? { ...f, precision: digits } : f)),
    }))
})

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

// 启动网格交易但基准价未填（含现价跌破网格价格下限被置空后未重设）：提交硬门禁的页内可见反馈
const gridBasePriceMissing = computed(() =>
  conditionActiveTypes.value.includes('gridTrading') && !(Number(strategyForm.gridBasePrice) > 0)
)

/** 价格下限低于止损的即时告警：网格下边界价不得低于止损价（缺任一项不提示） */
const gridLowerLimitWarning = computed(() => {
  const limit = Number(strategyForm.gridPriceLowerLimit)
  const stop = Number(strategyForm.stopLossPrice)
  return (limit > 0 && stop > 0) && limit < stop
})

/**
 * 网格交易-下次买入价计算与止损价安全线比对
 * 下次买入价 = 基准价 × (1 - 跌(%)/100)；缺 基准价/跌(%) 时不计算；
 * 无止损价时仅展示买入价，不比对。
 * 买入价/间距公式统一走 calcGridNextBuyGap 共享纯函数（与提交硬门禁同口径，避免两处漂移）。
 * 安全线 = 止损价 × (1 + 涨(%)/100)：买入价至少高于止损价一个涨档（一个反弹卖出档），
 * 买入后才有「涨一个涨档卖出盈利」对「跌至止损价退出」的对称空间（未设置涨档时退化为最小间距 1%，与硬门禁同口径）；
 * 买入价在止损价上方但低于安全线判定「贴近」——买入后不足一个涨档就会触及止损（warning 软提示，与 1% 硬门禁并存）；
 * 买入价不高于止损价：间距不足一个涨档（未设涨档按 1%）判「刚卖就买」风险（止损卖出后很快再次买入）→ warning +「规避」；
 * 间距足够视为「止损后低位接回」的正常配置 → info 中性展示（不显示「规避」、不影响提交）。
 * 满足安全线允许的最大整数跌档 maxSafeDown = floor((1 - 安全线/基准价)×100)：
 * 跌档越大买入价越低、越贴近止损，故建议方向为「跌档 ≤ maxSafeDown」；
 * 基准价本身距止损不足一个涨档时 maxSafeDown ≤ 0，只能上调基准价或下调止损价。
 * 判定一律用未舍入值，避免价格按精度取整后边界翻转。
 * 价格按证券类型取小数位（股票 2 位 / ETF·转债 3 位）
 */
// 涨档未设置时安全线比对/低于止损间距判定退化的最小间距（%），与提交硬门禁（usePersonalReview GRID_NEXT_BUY_STOP_MIN_GAP_PCT）同口径
const NEXT_BUY_STOP_MIN_GAP_PCT = 1
/** 网格交易-止损价展示：固定保留 3 位小数，避免浮点计算尾差（如 37.379999999999995） */
const formatGridStop = (value) => Number(value).toFixed(3)
const gridNextBuyInfo = computed(() => {
  const base = Number(strategyForm.gridBasePrice)
  const down = Number(strategyForm.gridTradingDown)
  const up = Number(strategyForm.gridTradingUp)
  const stop = Number(strategyForm.stopLossPrice)
  // 买入价/间距与提交硬门禁共用同一公式；缺基准价/跌档时返回 null
  const gap = calcGridNextBuyGap({ base, down, stop })
  if (!gap) return null
  const digits = getPriceDigits(currentHolding.value?.stockCode)
  const upValid = up > 0
  const { nextBuyRaw } = gap
  const nextBuy = Number(nextBuyRaw.toFixed(digits)) // 展示值，与价格 precision 对齐
  // 无止损价：仅展示买入价，不做比对（模板以 near === null 隐藏 alert）
  if (!(stop > 0)) {
    return { nextBuy, stop: 0, up: upValid ? up : null, down, safeLine: null, gapPct: null, maxSafeDown: null, near: null, belowStop: false, belowStopClose: false }
  }
  // 安全线用未舍入值参与判定，展示值按价格精度舍入
  const thresholdPct = upValid ? up : NEXT_BUY_STOP_MIN_GAP_PCT
  const safeLineRaw = stop * (1 + thresholdPct / 100)
  const safeLine = Number(safeLineRaw.toFixed(digits))
  // 买入价不高于止损价：间距不足一个涨档（未设涨档按 1%）才算「刚卖就买」风险——
  // 止损卖出后很快会再次触发网格买入；间距足够视为「止损后低位接回」的正常配置（info 中性展示）
  const belowStop = nextBuyRaw <= stop
  const belowStopClose = belowStop && gap.gapPct < thresholdPct
  // 买入价在止损价上方但低于安全线判定「贴近」——买入后不足一个涨档就会触及止损
  const near = belowStopClose || (!belowStop && nextBuyRaw < safeLineRaw)
  // 买入价距止损价的整数百分比（相对止损价），文案直观展示间距
  const gapPct = Math.round(gap.gapPct)
  // 满足安全线允许的最大整数跌档：跌档 ≤ maxSafeDown 时买入价 ≥ 安全线（向下取整后复验，防舍入边界翻转）
  let maxSafeDown = Math.floor((1 - safeLineRaw / base) * 100)
  while (maxSafeDown >= 1 && base * (1 - maxSafeDown / 100) < safeLineRaw) {
    maxSafeDown -= 1
  }
  return { nextBuy, stop, up: upValid ? up : null, down, safeLine, gapPct, maxSafeDown, near, belowStop, belowStopClose }
})

/** 比对提示描述文案：间距用整数百分比，安全线/买入价按证券类型精度展示；涨档未设置时按最小间距 1% 口径 */
const nextBuyCompareDesc = computed(() => {
  const info = gridNextBuyInfo.value
  if (!info || info.near === null) return ''
  const head = `下跌 ${info.down}%（跌档）后买入价 ${info.nextBuy}，距止损价 ${formatGridStop(info.stop)}`
  // 低于止损价场景文案带方向（低于），避免「距止损价 X%」绝对距离的方向歧义
  const belowHead = `下跌 ${info.down}%（跌档）后买入价 ${info.nextBuy}，低于止损价 ${formatGridStop(info.stop)}`
  // 1) 买入价低于止损价且间距不足一个涨档：止损卖出后很快会再次买入（刚卖就买）风险，请拉开间距
  if (info.belowStopClose) {
    return info.up !== null
      ? `${belowHead} 仅 ${info.gapPct}%，不足一个涨档（${info.up}%）；止损卖出后很快会再次买入，请调整「跌(%)」或「基准价」拉开间距。`
      : `${belowHead} 仅 ${info.gapPct}%，不足最小间距 1%（未设置涨(%)）；止损卖出后很快会再次买入，请调整「跌(%)」或「基准价」拉开间距。`
  }
  // 2) 买入价低于止损价但间距足够：止损后低位接回的正常配置，中性展示
  if (info.belowStop) {
    return `${belowHead} 约 ${info.gapPct}%，间距充足。`
  }
  // 3) 买入价在止损价上方但低于安全线：留给反弹的空间不足一个涨档
  if (info.near) {
    const advice = info.maxSafeDown >= 1
      ? `建议跌档 ≤ ${info.maxSafeDown}%。`
      : `基准价距止损价不足一个涨档，请上调「基准价」或下调「止损价」。`
    return info.up !== null
      ? `${head} 仅 ${info.gapPct}%，小于一个涨档（${info.up}%）；安全线为 ${info.safeLine}（止损价再高 ${info.up}%），${advice}`
      : `${head} 仅 ${info.gapPct}%，不足最小间距 1%（未设置涨(%)），${advice}`
  }
  // 4) 买入价不低于安全线：间距充足
  return info.up !== null
    ? `${head} 约 ${info.gapPct}%，已留出至少一个涨档（${info.up}%）空间（安全线 ${info.safeLine}），间距充足。`
    : `${head} 约 ${info.gapPct}%（未设置涨(%)，按最小间距 1% 判断），间距充足。`
})

/** 提示条标题：低于止损（过近/间距充足）、上方贴近、上方间距充足 */
const nextBuyAlertTitle = computed(() => {
  const info = gridNextBuyInfo.value
  if (!info || info.near === null) return ''
  if (info.belowStop) {
    return info.near ? '买入价低于止损价且间距过近！' : '买入价低于止损价，间距充足'
  }
  return info.near ? '买入档贴近止损价！' : '买入档与止损价间距充足'
})

/** 当前激活的条件交易页签（默认第一个启动类型） */
const activeConditionTab = ref('')

/**
 * 条件交易类型勾选变化时：
 * - 勾选启动新类型 → 立即切换到该「新打开的模块」页签（本次核心需求）
 * - 取消勾选当前激活类型 → 自动切到剩余第一个启动类型
 * - 全部取消 → 清空，展示空态提示
 */
watch(conditionActiveTypes, (types, prevTypes = []) => {
  if (!types.length) {
    activeConditionTab.value = ''
    return
  }
  // 本次新增的类型：优先切到新勾选类型（仅用户勾选场景，prevTypes 非空）
  const added = types.filter((t) => !prevTypes.includes(t))
  if (prevTypes.length && added.length) {
    activeConditionTab.value = added[0]
    return
  }
  // 当前激活页签仍在启动列表中则保持不变
  if (types.includes(activeConditionTab.value)) return
  // 否则切到剩余第一个启动类型
  activeConditionTab.value = types[0]
}, { immediate: true })

/** 「冻结当前记录」：以当前表单网格参数生成一条冻结点记录 */
function recordGridFreezePoint() {
  const price = strategyForm.gridBasePrice
  if (price === undefined || price === null || price === '') {
    ElMessage.warning('请先填写网格基准价，再记录冻结点')
    return
  }
  // tier 优先取表单当前填写的 涨/跌 档位（合并回 "涨/跌" 字符串；用户刚修改的值，未保存时 currentGridTier 仍是旧值）
  const tier = mergeGridTradingValue(strategyForm.gridTradingUp, strategyForm.gridTradingDown) || currentGridTier.value || ''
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
  // 记录后仅清空「冻结数量」（冻结量已存入冻结点）；基准价/买卖数量保留，便于连续记录与规避后提示区持续可见
  strategyForm.gridFrozenQty = undefined
  ElMessage.success('已记录冻结点并清空冻结数量，保存后生效')
}

/**
 * 「规避」：买入档贴近止损（含低于止损价-过近）时的快捷操作
 * 1) 当前持仓数量填入「冻结数量」；2) 冻结当前记录（保留贴近止损的深跌档参数，便于日后恢复）；
 * 3) 「跌(%)」调小到满足安全线（买入价 ≥ 止损价再高一个涨档）的最大整数跌幅，使买入价回到安全线上方
 */
function handleGridAvoid() {
  const qty = Number(currentHolding.value?.quantity) || 0
  strategyForm.gridFrozenQty = qty // 先填冻结数量，再冻结记录
  recordGridFreezePoint()
  const info = gridNextBuyInfo.value
  const down = Number(strategyForm.gridTradingDown) || 0
  // 数据缺失或无需规避（near=false：低于止损价-间距足够，或止损价上方-不贴近）则不改值
  // （防御：near=true 时 maxSafeDown 数学上必小于当前跌档）
  if (!info || !info.near) {
    ElMessage.info('当前跌档已满足安全间距，无需调整')
    return
  }
  // 无法仅靠调小跌档修复：基准价本身距止损价不足一个涨档
  if (!(info.maxSafeDown >= 1) || info.maxSafeDown >= down) {
    ElMessage.info('基准价距止损价不足一个涨档，请上调基准价或下调止损价')
    return
  }
  strategyForm.gridTradingDown = info.maxSafeDown // 整数档（字段 precision 2，整数为合法值）
  ElMessage.success(`已将跌档调整到 ${info.maxSafeDown}%，买入价距止损价至少一个涨档`)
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

/* 下次买入价与止损价间距不足 1% 即时告警：与价格下限告警同级醒目程度 */
.condition-trading__next-buy-too-close-warning {
  margin-bottom: 8px;
}

/* 盈利网格未填冻结数量即时告警：与止损/价格下限告警同级醒目程度 */
.condition-trading__grid-frozen-warning {
  margin-bottom: 8px;
}

/* 网格交易-下次买入价提示条：标签行在上、比对提示条在下（纵向排列） */
.condition-trading__next-buy {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 6px;
  margin: 8px 0 0;
  font-size: 13px;
}

.condition-trading__next-buy-head {
  display: flex;
  align-items: center;
  gap: 6px;
}

.condition-trading__next-buy-label {
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}

.condition-trading__next-buy-price {
  font-weight: 600;
  color: var(--el-color-primary);
}

.condition-trading__next-buy-stop {
  font-weight: 600;
  color: var(--el-color-danger);
}

.condition-trading__next-buy-compare {
  margin: 0;
}

/* 「规避」按钮：与描述文案留出行间距，纵向布局下不被拉伸 */
.condition-trading__next-buy-avoid {
  align-self: flex-start;
  margin-top: 6px;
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

<style scoped>
/* 内嵌在「条件单」卡片里：只留一条分隔线，不再有卡片边框与阴影 */
.condition-trading-embedded {
  margin-top: 12px;
  padding-top: 8px;
  border-top: 1px dashed var(--el-border-color-lighter, #e4e7ed);
}
.condition-trading-embedded__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 2px 8px;
  cursor: pointer;
  user-select: none;
}
.condition-trading-embedded__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-regular, #606266);
}
/* 外层卡片已经有 8px 内边距，内嵌区块不再叠加，避免越缩越窄 */
.condition-trading-embedded > .collapse-card__body {
  padding: 0;
}
</style>
