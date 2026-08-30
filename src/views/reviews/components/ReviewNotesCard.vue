<template>
  <!-- 复盘笔记（含上一条记录 + 笔记输入） -->
  <div class="collapse-card" data-toc-key="reviewNotes">
    <div class="collapse-card__header" @click="toggleSection('reviewNotes')">
      <span class="collapse-card__title">复盘笔记<span style="color: var(--danger); margin-left: 4px;">*</span></span>
      <el-icon class="collapse-card__arrow" :class="{ 'is-expanded': sectionCollapseMap.reviewNotes }">
        <ArrowDown />
      </el-icon>
    </div>
    <el-collapse-transition>
      <div v-show="sectionCollapseMap.reviewNotes" class="collapse-card__body">
        <!-- 上一条复盘记录（该股票的历史复盘记录） -->
        <div v-if="previousRecord" class="previous-record">
          <div class="previous-record-content">
            <div class="prev-stock-info">
              <span class="prev-stock-name">{{ previousRecord.stockName }}</span>
              <el-tag size="small" type="info">{{ previousRecord.stockCode }}</el-tag>
              <span class="prev-review-title">{{ previousRecord.reviewTitle }}</span>
              <!-- 多条历史记录时：时间可点击，下拉切换其他时间的记录 -->
              <el-dropdown
                v-if="previousRecordList.length > 1"
                trigger="click"
                class="prev-review-time prev-review-time--switchable"
                @command="handleSwitchPreviousRecord"
              >
                <span class="prev-review-time__trigger">
                  {{ previousRecord.reviewTime?.slice(0, 10) }}
                  <el-icon class="prev-review-time__arrow"><ArrowDown /></el-icon>
                </span>
                <template #dropdown>
                  <el-dropdown-menu>
                    <el-dropdown-item
                      v-for="(record, index) in previousRecordList"
                      :key="record.reviewId ?? index"
                      :command="index"
                      :disabled="index === currentPreviousIndex"
                    >
                      {{ record.reviewTime?.slice(0, 10) }} {{ record.reviewTitle }}
                    </el-dropdown-item>
                  </el-dropdown-menu>
                </template>
              </el-dropdown>
              <span v-else class="prev-review-time">{{ previousRecord.reviewTime?.slice(0, 10) }}</span>
            </div>
            <!-- 昨日预计（从历史笔记【预计明日】行解析，红涨绿跌配色） -->
            <div v-if="previousPrediction" class="prev-prediction">
              <span class="prev-prediction-label">昨日预计：</span>
              <span class="prev-prediction-value" :class="predictionClass(previousPrediction)">
                {{ previousPrediction }}
              </span>
            </div>
            <!-- 昨日股票方案（从历史笔记【股票方案】行解析） -->
            <div v-if="previousStockPlan" class="prev-prediction">
              <span class="prev-prediction-label">昨日方案：</span>
              <span class="prev-prediction-value flat">{{ previousStockPlan }}</span>
            </div>
            <div v-if="previousNoteContent" class="prev-note">
              <span class="prev-note-label">笔记：</span>
              <span class="prev-note-text">{{ previousNoteContent }}</span>
            </div>
            <div v-else class="prev-note empty">无笔记</div>
          </div>
        </div>
        <div v-else-if="previousRecordLoading" class="previous-record">
          <span class="prev-loading">查询中...</span>
        </div>

        <div class="review-input-section">
          <!-- 预计明天涨跌下拉框 + 今日涨跌提示（红涨绿跌配色） -->
          <div class="review-prediction-row">
            <span class="review-prediction-label">预计明天涨跌</span>
            <el-select
              v-model="currentPrediction"
              placeholder="请选择"
              size="small"
              clearable
              class="review-prediction-select"
            >
              <el-option v-for="opt in EXPECT_OPTIONS" :key="opt" :label="opt" :value="opt" />
            </el-select>
            <span v-if="todayChangeText" class="review-today-change" :class="todayChangeClass">
              今日：{{ todayChangeText }}
            </span>
          </div>
          <!-- 股票方案：按计算模型（盈利/亏本）切换数据字典选项 -->
          <div class="review-prediction-row">
            <span class="review-prediction-label">股票方案</span>
            <DictSelect
              v-model="currentStockPlan"
              :dict-key="stockPlanDictKey"
              placeholder="请选择"
              size="small"
              clearable
              width="120px"
              class="review-prediction-select"
            />
          </div>
          <el-input
            v-model="currentNote"
            type="textarea"
            :rows="8"
            placeholder="请在模板基础上补充复盘内容..."
            class="review-textarea"
          />
        </div>
      </div>
    </el-collapse-transition>
  </div>
</template>

<script setup>
defineOptions({ name: 'ReviewNotesCard' })

import { computed } from 'vue'
import { ArrowDown } from '@element-plus/icons-vue'
import { DictSelect } from '@/components/base'
import { usePersonalReviewContext } from '../composables/usePersonalReviewContext'
import { predictionClass } from '../reviewFormatters'

/** 个人复盘共享上下文 */
const {
  sectionCollapseMap, toggleSection,
  previousRecord, previousRecordLoading, previousRecordList, currentPreviousIndex,
  handleSwitchPreviousRecord,
  currentPrediction, currentStockPlan, currentNote, stockPlanDictKey,
  todayChangeText, EXPECT_OPTIONS,
  parsePrediction, parseStockPlan, stripStructuredLines,
} = usePersonalReviewContext()

/** 上一条记录中的昨日预计（从笔记文本解析【预计明日】） */
const previousPrediction = computed(() => parsePrediction(previousRecord.value?.note))
/** 上一条记录中的昨日股票方案（从笔记文本解析【股票方案】） */
const previousStockPlan = computed(() => parseStockPlan(previousRecord.value?.note))
/** 上一条记录笔记内容（去除结构化标签行，避免与昨日预计/方案重复展示） */
const previousNoteContent = computed(() => stripStructuredLines(previousRecord.value?.note))
/** 今日涨跌颜色类（文案格式：上涨 +2.35% / 下跌 -1.20%） */
const todayChangeClass = computed(() => predictionClass(todayChangeText.value?.split(' ')[0]))
</script>

<style scoped>
@import './collapseCard.css';

.review-input-section {
  margin-bottom: 0;
}

.review-textarea {
  width: 100%;
}

/* ===== 预计明天涨跌下拉框 + 今日涨跌提示 ===== */
.review-prediction-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}
.review-prediction-label {
  font-size: 13px;
  color: var(--text-secondary, var(--text-tertiary));
  flex-shrink: 0;
}
.review-prediction-select {
  width: 120px;
}
/* 今日涨跌颜色：红涨绿跌（A股惯例） */
.review-today-change { font-size: 12px; }
.review-today-change.up { color: var(--rise); }
.review-today-change.down { color: var(--fall); }
.review-today-change.flat { color: var(--text-tertiary); }

/* ===== 上一条记录 ===== */
.previous-record {
  margin-bottom: 8px;
  padding: 6px;
  background: #fafafa;
  border: 1px solid var(--border);
  border-radius: 6px;
}

.previous-record-content {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.prev-stock-info {
  display: flex;
  align-items: center;
  gap: 6px;
}

.prev-stock-name {
  font-weight: 500;
  font-size: 14px;
}

.prev-review-title {
  font-size: 12px;
  color: var(--text-secondary, var(--text-tertiary));
  margin-left: 4px;
}

.prev-review-time {
  font-size: 11px;
  color: var(--text-tertiary);
  margin-left: auto;
}

/* 可切换态：多条历史记录时时间可点击（下拉切换） */
.prev-review-time--switchable {
  cursor: pointer;
  color: var(--text-tertiary);
  transition: color 0.2s;
}
.prev-review-time--switchable:hover {
  color: var(--el-color-primary, var(--info));
}
.prev-review-time__trigger {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}
.prev-review-time__arrow {
  font-size: 10px;
}

.prev-loading {
  font-size: 13px;
  color: var(--text-tertiary);
}

.prev-note {
  font-size: 13px;
  color: var(--text-secondary, var(--text-tertiary));
  line-height: 1.5;
}

.prev-note.empty {
  color: var(--text-tertiary);
  font-style: italic;
}

.prev-note-label {
  color: var(--text-secondary, var(--text-tertiary));
}

/* ===== 昨日预计（从历史笔记【预计明日】行解析，红涨绿跌配色） ===== */
.prev-prediction {
  font-size: 13px;
  line-height: 1.5;
}
.prev-prediction-label {
  color: var(--text-secondary, var(--text-tertiary));
  font-weight: 500;
}
.prev-prediction-value { font-weight: 600; }
.prev-prediction-value.up { color: var(--rise); }
.prev-prediction-value.down { color: var(--fall); }
.prev-prediction-value.flat { color: var(--text-tertiary); }
</style>
