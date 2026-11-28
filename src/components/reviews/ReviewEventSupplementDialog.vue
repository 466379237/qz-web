<!--
 * 复盘事件补齐弹窗
 * 统一周期复盘（周/月）「未来事件」区块会注入日历/备忘录尚未记录的候选事件（suggestedEvents），
 * 这里逐条确认（可编辑标题/日期/内容、选择写入目标）后写入日历或备忘录，支持逐条与批量添加。
 * 后端已做去重护栏（重复提交返回既有行），前端不再额外判重。
-->
<template>
  <el-dialog
    v-model="visible"
    :title="dialogTitle"
    width="680px"
    append-to-body
    destroy-on-close
  >
    <div class="review-supplement">
      <p class="review-supplement__tip">
        以下事件尚未记录到日历/备忘录，确认信息后可逐条或全部添加。
      </p>

      <div v-if="itemsRef.length" class="review-supplement__list">
        <div v-for="item in itemsRef" :key="item.key" class="review-supplement__item">
          <div class="review-supplement__row">
            <el-date-picker
              v-model="item.date"
              type="date"
              value-format="YYYY-MM-DD"
              placeholder="事件日期"
              size="small"
              class="review-supplement__date"
            />
            <el-input
              v-model="item.title"
              size="small"
              placeholder="事件标题"
              class="review-supplement__title"
            />
            <el-tag v-if="item.type" size="small" type="info">{{ item.type }}</el-tag>
          </div>

          <el-input
            v-model="item.content"
            type="textarea"
            :rows="2"
            size="small"
            placeholder="事件内容/影响说明"
            class="review-supplement__content"
          />

          <div class="review-supplement__row">
            <span class="review-supplement__label">添加到：</span>
            <el-radio-group v-model="item.target" size="small">
              <el-radio-button value="calendar">日历</el-radio-button>
              <el-radio-button value="memo">备忘录</el-radio-button>
            </el-radio-group>
            <!-- 备忘录额外记录影响方向，供后续复盘注入智能体判断利好/利空 -->
            <el-select
              v-if="item.target === 'memo'"
              v-model="item.impactDirection"
              size="small"
              class="review-supplement__direction"
            >
              <el-option label="利好" value="POSITIVE" />
              <el-option label="利空" value="NEGATIVE" />
              <el-option label="中性" value="NEUTRAL" />
            </el-select>
            <el-button
              type="primary"
              size="small"
              :loading="item.adding"
              class="review-supplement__add"
              @click="handleAdd(item)"
            >
              添加
            </el-button>
          </div>
        </div>
      </div>
      <el-empty v-else description="候选事件已全部处理" :image-size="60" />
    </div>

    <template #footer>
      <el-button size="small" @click="visible = false">关闭</el-button>
      <el-button
        type="primary"
        size="small"
        :loading="batchAddingRef"
        :disabled="!itemsRef.length"
        @click="handleAddAll"
      >
        全部添加
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
defineOptions({ name: 'ReviewEventSupplementDialog' })

import { ref, computed, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { createCalendarEvent } from '@/api/calendarEvent'
import { createMemo } from '@/api/memo'
import type { ReviewPeriod, WeeklyAnalysisReportData } from '@/api/hotspot'
import type { MemoImpactDirection } from '@/types'

/** 候选事件（与服务端注入的 forwardEvents.suggestedEvents 元素一致） */
type SuggestedEvent = NonNullable<
  NonNullable<WeeklyAnalysisReportData['forwardEvents']>['suggestedEvents']
>[number]

const props = defineProps<{
  modelValue: boolean
  suggestedEvents: SuggestedEvent[]
  period: ReviewPeriod
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  /** 单条添加成功：携带原始候选事件，父级据此移除并可选刷新 */
  (e: 'added', event: SuggestedEvent): void
}>()

/** 双向绑定代理：el-dialog v-model 读写 modelValue */
const visible = computed({
  get: () => props.modelValue,
  set: (v: boolean) => emit('update:modelValue', v),
})

/** 可编辑行：source 指向原始候选事件，添加成功后通知父级移除 */
interface SupplementItem {
  key: string
  source: SuggestedEvent
  date: string
  title: string
  content: string
  type: string
  /** 原始影响说明：备忘录写入 impactNote */
  impact: string
  target: 'calendar' | 'memo'
  impactDirection: MemoImpactDirection
  adding: boolean
}

const itemsRef = ref<SupplementItem[]>([])
const batchAddingRef = ref(false)

const periodLabel = computed(() => (props.period === 'month' ? '月复盘' : '周复盘'))
const dialogTitle = computed(() => `补充未记录事件（${periodLabel.value}）`)

/** 每次打开弹窗重建可编辑列表，避免残留上一轮的编辑内容 */
watch(
  () => props.modelValue,
  (open) => {
    if (!open) return
    itemsRef.value = (props.suggestedEvents || []).map((ev, idx) => ({
      key: `${ev.date || ''}-${ev.title || ''}-${idx}`,
      source: ev,
      date: ev.date || '',
      title: ev.title || '',
      content: ev.impact || '',
      type: ev.type || '',
      impact: ev.impact || '',
      target: ev.suggestedTarget === 'memo' ? 'memo' : 'calendar',
      impactDirection: 'NEUTRAL',
      adding: false,
    }))
  },
  { immediate: true },
)

/** 添加前校验：日期/标题必填 */
function validateItem(item: SupplementItem): boolean {
  if (!item.date) {
    ElMessage.warning('请选择事件日期')
    return false
  }
  if (!item.title.trim()) {
    ElMessage.warning('请填写事件标题')
    return false
  }
  return true
}

/** 单条写入：日历走 createCalendarEvent，备忘录走 createMemo（EVENT 规则 + 影响方向） */
async function submitItem(item: SupplementItem): Promise<void> {
  if (item.target === 'calendar') {
    const res = await createCalendarEvent({
      date: item.date,
      title: item.title.trim(),
      content: item.content.trim(),
      priority: 2,
    })
    if (res.code !== 0) throw new Error(res.message || '日历事件添加失败')
    return
  }
  const res = await createMemo({
    title: item.title.trim(),
    content: item.content.trim(),
    ruleType: 'EVENT',
    eventStartDate: item.date,
    impactDirection: item.impactDirection,
    impactNote: item.impact,
  })
  if (res.code !== 0) throw new Error(res.message || '备忘录添加失败')
}

/** 成功后从列表移除并通知父级 */
function removeItem(item: SupplementItem) {
  itemsRef.value = itemsRef.value.filter((i) => i.key !== item.key)
  emit('added', item.source)
}

/** 逐条添加 */
async function handleAdd(item: SupplementItem) {
  if (item.adding || !validateItem(item)) return
  item.adding = true
  try {
    await submitItem(item)
    ElMessage.success(`已添加到${item.target === 'calendar' ? '日历' : '备忘录'}`)
    removeItem(item)
  } catch (e: any) {
    ElMessage.error(e?.message || '添加失败，请稍后重试')
  } finally {
    item.adding = false
  }
}

/** 全部添加：逐条提交，汇总提示成功/失败数量 */
async function handleAddAll() {
  if (batchAddingRef.value || !itemsRef.value.length) return
  batchAddingRef.value = true
  let okCount = 0
  let failCount = 0
  try {
    // 快照当前列表：成功项会在循环中移除，遍历快照避免索引错位
    const snapshot = [...itemsRef.value]
    for (const item of snapshot) {
      if (!validateItem(item)) {
        failCount++
        continue
      }
      item.adding = true
      try {
        await submitItem(item)
        okCount++
        removeItem(item)
      } catch {
        failCount++
      } finally {
        item.adding = false
      }
    }
    if (okCount) ElMessage.success(`成功添加 ${okCount} 个事件`)
    if (failCount) ElMessage.error(`${failCount} 个事件添加失败，请检查日期/标题后重试`)
  } finally {
    batchAddingRef.value = false
  }
}
</script>

<style scoped>
.review-supplement__tip {
  margin: 0 0 10px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.review-supplement__list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-height: 56vh;
  overflow-y: auto;
}

.review-supplement__item {
  padding: 10px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 6px;
}

.review-supplement__row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.review-supplement__date {
  width: 150px;
  flex-shrink: 0;
}

.review-supplement__title {
  flex: 1;
}

.review-supplement__content {
  margin: 8px 0;
}

.review-supplement__label {
  flex-shrink: 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.review-supplement__direction {
  width: 100px;
}

.review-supplement__add {
  margin-left: auto;
}
</style>