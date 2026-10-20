<!--
 * 复盘提交门禁 - 一次性问题清单弹窗
 * 背景：原先 10 条门禁串行 if，一轮只报一条，用户要反复点 10 次才知道还差什么。
 * 现由 reviewRules.js 一次跑完全部规则，本弹窗把问题按股票分组列全，每条带「去修」定位。
-->
<template>
  <el-dialog
    :model-value="modelValue"
    :title="`还有 ${issues.length} 项需要处理`"
    width="560px"
    :close-on-click-modal="false"
    @update:model-value="(v: boolean) => emit('update:modelValue', v)"
  >
    <div class="issue-dialog__lead">
      以下内容不满足提交条件，修好后才能<span class="issue-dialog__action">{{ actionText }}</span>。
      点击「去修」会自动跳到对应位置。
    </div>

    <div class="issue-dialog__groups">
      <div v-for="group in groups" :key="group.stockCode" class="issue-group">
        <div class="issue-group__head">
          <span class="issue-group__name">{{ group.stockName }}</span>
          <span class="issue-group__code">{{ group.stockCode }}</span>
          <el-tag v-if="group.stockCode === currentCode" size="small" type="primary" effect="plain">当前</el-tag>
        </div>
        <div v-for="item in group.items" :key="item.key" class="issue-item">
          <span class="issue-item__dot" />
          <span class="issue-item__text">
            <span class="issue-item__label">{{ item.label }}</span>
            <span class="issue-item__reason">{{ item.reason }}</span>
          </span>
          <el-button size="small" type="primary" link @click="emit('fix', item)">去修</el-button>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="issue-dialog__footer">
        <span class="issue-dialog__hint">修好后重新点击提交即可</span>
        <el-button type="primary" @click="emit('update:modelValue', false)">知道了</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { groupIssuesByStock, type ReviewIssue } from '@/composables/personalReview/reviewRules'

defineOptions({ name: 'ReviewIssueDialog' })

const props = withDefaults(defineProps<{
  modelValue: boolean
  issues: ReviewIssue[]
  /** 被拦截的动作文案，如「进入下一只」「完成个人复盘」 */
  actionText?: string
  /** 当前股票代码（用于标记「当前」） */
  currentCode?: string
}>(), {
  actionText: '提交',
  currentCode: '',
})

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  fix: [issue: ReviewIssue]
}>()

const groups = computed(() => groupIssuesByStock(props.issues))
</script>

<style scoped>
.issue-dialog__lead {
  font-size: 13px;
  color: var(--text-secondary);
  margin-bottom: 10px;
}

.issue-dialog__action {
  color: var(--danger);
  font-weight: 600;
  padding: 0 2px;
}

.issue-dialog__groups {
  max-height: 44vh;
  overflow-y: auto;
  border: 1px solid var(--border-light);
  border-radius: 6px;
}

.issue-group + .issue-group {
  border-top: 1px solid var(--border-light);
}

.issue-group__head {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px 10px;
  background: #f5f7fa;
  font-size: 13px;
}

.issue-group__name {
  font-weight: 600;
}

.issue-group__code {
  color: var(--text-tertiary);
  font-family: var(--font-mono);
  font-size: 12px;
}

.issue-item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 6px 10px 6px 14px;
}

.issue-item__dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--danger);
  margin-top: 6px;
  flex-shrink: 0;
}

.issue-item__text {
  flex: 1;
  font-size: 13px;
  line-height: 1.5;
}

.issue-item__label {
  font-weight: 600;
  margin-right: 6px;
}

.issue-item__reason {
  color: var(--text-secondary);
}

.issue-dialog__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.issue-dialog__hint {
  font-size: 12px;
  color: var(--text-tertiary);
}
</style>
