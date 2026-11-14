<template>
  <!-- 复盘提醒汇总弹窗：进入页面 / 切股时自动触发的多类提醒（市场状态确认 / 冻结上涨 /
       跌破价格线 / 多模式提醒）合并为一个弹窗分区展示，各项保留原操作语义；
       动作逻辑经 useReviewReminders 注册的 handler 执行（独立组件符合弹窗规范） -->
  <el-dialog
    :model-value="modelValue"
    :title="`复盘提醒（${sortedReminders.length} 项）`"
    width="560px"
    :close-on-click-modal="false"
    @update:model-value="handleVisibleChange"
  >
    <div class="review-reminders-dialog__list">
      <div
        v-for="item in sortedReminders"
        :key="item.id"
        class="review-reminders-dialog__item"
        :class="{ 'review-reminders-dialog__item--handled': item.handled }"
      >
        <div class="review-reminders-dialog__item-header">
          <el-tag :type="levelTagType[item.level] || 'info'" size="small" effect="light">
            {{ item.title }}
          </el-tag>
          <el-icon v-if="item.handled" class="review-reminders-dialog__done">
            <CircleCheckFilled />
          </el-icon>
        </div>
        <div class="review-reminders-dialog__message">{{ item.message }}</div>

        <!-- 市场状态区块：迁移原 MarketStatusDialog 交互（状态选择 + 档位预览联动 + 跷跷板建议） -->
        <template v-if="item.kind === 'marketStatus' && !item.handled">
          <div class="review-reminders-dialog__options">
            <span class="review-reminders-dialog__label">当前市场状态：</span>
            <el-radio-group :model-value="selectedMap[item.id]" @update:model-value="v => selectStatus(item, v)">
              <el-radio-button
                v-for="opt in MARKET_STATUS_OPTIONS"
                :key="opt.value"
                :value="opt.value"
              >
                {{ opt.label }}
              </el-radio-button>
            </el-radio-group>
          </div>
          <!-- 档位调整预览：随选择联动（确认前所见即所得），无调整时展示基准说明 -->
          <div v-if="tierTip" class="review-reminders-dialog__tier-tip">
            <el-icon><Grid /></el-icon>
            {{ tierTip }}
          </div>
          <!-- 跷跷板模式：趋势转换节点调仓建议（状态切换时展示） -->
          <el-alert
            v-if="conversionAdviceFor(item)"
            type="warning"
            :closable="false"
            show-icon
            class="review-reminders-dialog__conversion"
            :title="conversionAdviceFor(item)"
          />
          <div class="review-reminders-dialog__hint">
            确认后立即保存状态；选择「保持现状」将不改动已保存状态，并记住本条 AI 建议，同一建议不再重复提醒。该股已启动网格交易时，将按确认的状态自动调整「涨/跌」档位（可再手动修改）。
          </div>
        </template>

        <!-- 操作按钮区：纯提醒（notice）无操作；处理/跳过后置灰打勾 -->
        <div v-if="item.kind !== 'notice'" class="review-reminders-dialog__actions">
          <template v-if="!item.handled">
            <el-button size="small" @click="emit('action', item, 'skip')">
              {{ actionTexts[item.kind]?.skip || '暂不处理' }}
            </el-button>
            <el-button
              size="small"
              type="primary"
              :disabled="item.kind === 'marketStatus' && !selectedMap[item.id]"
              @click="emit('action', item, 'confirm')"
            >
              {{ actionTexts[item.kind]?.confirm || '确认' }}
            </el-button>
          </template>
          <span v-else class="review-reminders-dialog__handled-text">已处理</span>
        </div>
      </div>
    </div>
    <template #footer>
      <el-button type="primary" @click="emit('close')">关闭</el-button>
    </template>
  </el-dialog>
</template>

<script setup>
defineOptions({ name: 'ReviewRemindersDialog' })

import { computed, reactive, watch } from 'vue'
import { Grid, CircleCheckFilled } from '@element-plus/icons-vue'
import { MARKET_STATUS_OPTIONS, STRATEGY_MODES, buildConversionAdvice } from '@/constants/marketStatus'

const props = defineProps({
  /** 弹窗显隐（v-model） */
  modelValue: { type: Boolean, default: false },
  /** 待展示提醒项列表（useReviewReminders.pendingReminders） */
  reminders: { type: Array, default: () => [] },
  /** 市场状态档位调整预览文案（useMarketStatus 按区块内选中状态实时计算） */
  tierTip: { type: String, default: '' },
})

const emit = defineEmits(['update:modelValue', 'close', 'action'])

/** 提醒等级 → 标签颜色映射（与原 ElMessageBox 的 type 语义一致） */
const levelTagType = { error: 'danger', warning: 'warning', info: 'info' }

/** 各 kind 操作按钮文案（沿用原独立弹窗的按钮文字） */
const actionTexts = {
  frozenRisen: { confirm: '更新基准价', skip: '暂不调整' },
  priceBroken: { confirm: '置空并重设', skip: '暂不处理' },
  marketStatus: { confirm: '确认', skip: '保持现状（不再提醒）' },
}

/** 排序：error 在前 → warning → info（风险优先展示） */
const sortedReminders = computed(() => {
  const order = { error: 0, warning: 1, info: 2 }
  return [...props.reminders].sort((a, b) => (order[a.level] ?? 3) - (order[b.level] ?? 3))
})

/** 市场状态区块内各提醒项的选中值（key=提醒项 id），打开时由 payload.selected 初始化 */
const selectedMap = reactive({})

/**
 * 初始化各市场状态项的选中值 = AI 建议状态（payload.selected）
 * 弹窗改为“命中即弹”，打开后仍可能有新提醒实时追加，故同时监听提醒数量变化；
 * 已初始化的项不覆盖（保留用户在区块内的改选）
 */
function initSelectedStatuses() {
  props.reminders
    .filter(item => item.kind === 'marketStatus' && !item.handled)
    .forEach((item) => {
      if (selectedMap[item.id] === undefined) {
        selectedMap[item.id] = item.payload?.selected || ''
      }
    })
}

watch(
  () => [props.modelValue, props.reminders.length],
  ([visible]) => {
    if (!visible) return
    initSelectedStatuses()
  },
)

/** 改选状态：同步写回 payload.selected（驱动 useMarketStatus 的 tierTip 实时联动） */
function selectStatus(item, value) {
  selectedMap[item.id] = value
  if (item.payload) item.payload.selected = value
}

/** 跷跷板模式：趋势转换节点调仓建议（仅状态切换时展示） */
function conversionAdviceFor(item) {
  if (item.payload?.strategyMode !== STRATEGY_MODES.SEESAW) return ''
  return buildConversionAdvice(item.payload?.savedStatus, selectedMap[item.id])
}

/** 弹窗显隐变化：用户点 X / 遮罩关闭时走统一 close（清空列表） */
function handleVisibleChange(visible) {
  if (!visible) emit('close')
  else emit('update:modelValue', visible)
}
</script>

<style scoped>
/* ===== 复盘提醒汇总弹窗 ===== */
.review-reminders-dialog__list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 60vh;
  overflow-y: auto;
}

/* 提醒区块卡片：区块间距 8px、内边距 10px（间距规范） */
.review-reminders-dialog__item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  background: var(--el-fill-color-blank);
}

/* 已处理区块：置灰弱化 */
.review-reminders-dialog__item--handled {
  opacity: 0.55;
}

.review-reminders-dialog__item-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.review-reminders-dialog__done {
  font-size: 16px;
  color: var(--el-color-success);
}

.review-reminders-dialog__message {
  font-size: 13px;
  line-height: 1.7;
  color: var(--el-text-color-primary);
  white-space: pre-line;
}

.review-reminders-dialog__options {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 2px;
}

.review-reminders-dialog__label {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}

/* 档位调整预览行：突出可执行的档位结果 */
.review-reminders-dialog__tier-tip {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 6px 8px;
  font-size: 12px;
  font-weight: 500;
  color: var(--el-color-primary);
  background: var(--el-fill-color-lighter);
  border-radius: 6px;
}

/* 跷跷板模式转换节点调仓建议 */
.review-reminders-dialog__conversion {
  margin-top: 2px;
}

.review-reminders-dialog__hint {
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.review-reminders-dialog__actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
}

.review-reminders-dialog__handled-text {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>
