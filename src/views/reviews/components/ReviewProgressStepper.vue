<template>
  <!-- 个人复盘环节进度条：展示 5 环节，已完成可点击回跳，未完成置灰不可前跳 -->
  <div class="review-stepper">
    <div
      v-for="(ph, i) in phases"
      :key="ph.key"
      class="review-step"
      :class="stepClass(i)"
      :aria-disabled="i > clickLimit"
      @click="handleClick(i)"
    >
      <div class="review-step__head">
        <span class="review-step__dot">{{ stepDot(i) }}</span>
      </div>
      <span v-if="i < phases.length - 1" class="review-step__line" :class="{ 'is-done': i < reached }"></span>
      <span class="review-step__label">{{ ph.label }}</span>
      <span v-if="hints[i]" class="review-step__hint">{{ hints[i] }}</span>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'

defineOptions({ name: 'ReviewProgressStepper' })

const props = defineProps({
  /** 当前选中的环节序号（0-3） */
  current: { type: Number, required: true },
  /** 数据实际已达的最高环节序号（0-3，-1 表示 AI 未完成锁定） */
  reached: { type: Number, default: -1 },
  /** 可点击上限（默认等于 reached）：用于「已达进入条件、尚待人工确认」的下一环节提前放开点击 */
  clickable: { type: Number, default: null },
  /** 环节元数据（[{ key, label }, ...]，顺序即序号） */
  phases: { type: Array, required: true },
  /** 每个环节下方的一行状态小字（如「3/8 已填」），用于说明卡在哪 */
  hints: { type: Array, default: () => [] },
})

const emit = defineEmits(['select'])

/** 实际可点击上限：未显式传入时与 reached 一致（保持旧行为） */
const clickLimit = computed(() => (props.clickable == null ? props.reached : props.clickable))

/**
 * 环节状态：current 高亮 / done 已到达可回跳 / pending 已达进入条件待确认（可点击） / idle 未达置灰
 * done 判定为「非当前且 index <= reached」：即使回跳到早期环节，
 * 所有到达过的后续环节也保持可回跳（避免最末端被误判为 idle）
 */
const stepClass = (i) => (i === props.current
  ? 'review-step--current'
  : i <= props.reached
    ? 'review-step--done'
    : i <= clickLimit.value ? 'review-step--pending' : 'review-step--idle')

/** 圆点文本：当前环节显示序号，已到达环节显示对勾 */
const stepDot = (i) => (i === props.current || i > props.reached ? i + 1 : '✓')

/** 仅允许点击当前或可点击上限内的环节（未达环节禁止前跳） */
const handleClick = (i) => {
  if (i <= clickLimit.value) emit('select', i)
}
</script>

<style scoped>
/* ===== 环节进度条（居中式步骤条：圆点+标题整体居中，连接线贯穿两侧） ===== */
.review-stepper {
  display: flex;
  padding: var(--space-page);
  margin-bottom: var(--space-section);
  background: var(--bg-card, #fff);
  border: 1px solid var(--border-light);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
}

.review-step {
  position: relative;
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  cursor: pointer;
  /* 圆点尺寸基准：圆点与连接线共用，随状态/断点调整 */
  --step-dot-size: 28px;
}

.review-step--current {
  --step-dot-size: 32px;
}

.review-step--idle {
  cursor: not-allowed;
}

.review-step__head {
  display: flex;
  justify-content: center;
}

/* 序号/对勾圆点：当前环节放大高亮，已完成展示对勾 */
.review-step__dot {
  position: relative;
  z-index: 1;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: var(--step-dot-size);
  height: var(--step-dot-size);
  border-radius: 50%;
  font-size: 14px;
  font-weight: 600;
  transition: all 0.2s;
}

/* 连接线：绝对定位于圆点行中线上，从本圆点中心延伸到下一格圆点中心 */
.review-step__line {
  position: absolute;
  top: calc(var(--step-dot-size) / 2 - 1px);
  left: 50%;
  width: 100%;
  height: 2px;
  border-radius: 1px;
  background: var(--el-border-color-lighter);
  transition: background 0.2s;
}

.review-step__line.is-done {
  background: var(--el-color-primary);
}

.review-step__label {
  display: block;
  margin-top: 5px;
  font-size: 12px;
  color: var(--text-secondary);
  text-align: center;
  white-space: nowrap;
  transition: color 0.2s;
}

/* 状态小字：告诉用户这个环节「差什么」（已确认 / 3/8 已填 / AI 分析中 …） */
.review-step__hint {
  display: block;
  margin-top: 1px;
  font-size: 11px;
  line-height: 1.4;
  color: var(--text-tertiary);
  text-align: center;
  white-space: nowrap;
}

.review-step--current .review-step__hint {
  color: var(--el-color-primary);
}

/* current：主色实心圆点 + 放大尺寸 + 标签高亮 */
.review-step--current .review-step__dot {
  font-size: 14px;
  color: #fff;
  background: var(--el-color-primary);
  box-shadow: 0 2px 6px rgba(var(--primary-rgb), 0.25);
}

.review-step--current .review-step__label {
  color: var(--el-color-primary);
  font-weight: 600;
}

/* done：主色描边圆点 + 主色标签，可点击回跳 */
.review-step--done .review-step__dot {
  color: var(--el-color-primary);
  border: 2px solid var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}

.review-step--done .review-step__label {
  color: var(--el-color-primary);
}

/* idle：灰色描边圆点 + 灰色标签，不可点击 */
.review-step--idle .review-step__dot {
  color: var(--el-text-color-placeholder);
  border: 2px solid var(--el-border-color);
  background: var(--el-fill-color-light);
}

.review-step--idle .review-step__label {
  color: var(--el-text-color-placeholder);
}

/* pending：已达进入条件但尚未人工确认的下一环节，可点击进入（与 idle 的灰色不可点明确区分） */
.review-step--pending {
  cursor: pointer;
}

.review-step--pending .review-step__dot {
  color: var(--el-color-primary);
  border: 2px dashed var(--el-color-primary-light-5);
  background: var(--el-color-primary-light-9);
}

.review-step--pending .review-step__label {
  color: var(--text-secondary);
}

.review-step--pending:hover .review-step__dot {
  border-style: solid;
  border-color: var(--el-color-primary);
}

/* ===== 交互反馈：可点击步骤 hover 放大、按压回弹，idle 无反馈 ===== */
.review-step:not(.review-step--idle):hover .review-step__dot {
  transform: scale(1.06);
}

.review-step:not(.review-step--idle):active .review-step__dot {
  transform: scale(0.96);
}

.review-step--done:hover .review-step__dot {
  border-color: var(--el-color-primary-dark-2);
  color: var(--el-color-primary-dark-2);
}

.review-step--done:hover .review-step__label {
  color: var(--el-color-primary-dark-2);
}

/* ===== 小屏/响应式适配 ===== */
@media (max-width: 768px) {
  .review-stepper { padding: 8px; }
  .review-step { --step-dot-size: 24px; }
  .review-step--current { --step-dot-size: 28px; }
  .review-step__dot { font-size: 12px; }
  .review-step--current .review-step__dot { font-size: 13px; }
  .review-step__label { font-size: 11px; white-space: normal; line-height: 1.2; }
}

@media (max-width: 480px) {
  .review-step { --step-dot-size: 20px; }
  .review-step--current { --step-dot-size: 24px; }
  .review-step__dot { font-size: 11px; }
  .review-step--current .review-step__dot { font-size: 12px; }
  .review-step__label { font-size: 10px; }
}
</style>