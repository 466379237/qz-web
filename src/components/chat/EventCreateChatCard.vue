<!--
 * 创建关注事件聊天确认卡片
 * 为什么可编辑：解析只能拿到一句话里的信息，缺的字段（常见是发生时间）直接在卡片上补，
 * 避免再让用户「重新输入一整句」；确认后由后端校验并落库。
-->
<template>
  <section class="event-card">
    <div class="event-card__head">创建关注事件确认</div>

    <div class="event-card__form">
      <div class="event-card__row">
        <span class="event-card__label">事件</span>
        <el-input
          v-model="form.title"
          size="small"
          maxlength="200"
          placeholder="事件标题，必填"
        />
      </div>

      <div class="event-card__row">
        <span class="event-card__label">发生时间</span>
        <el-date-picker
          v-model="form.occurredAt"
          type="datetime"
          size="small"
          value-format="YYYY-MM-DD HH:mm:ss"
          placeholder="必填"
          class="event-card__control"
        />
      </div>

      <div class="event-card__row">
        <span class="event-card__label">提醒</span>
        <el-date-picker
          v-model="form.followExpireAtDate"
          type="date"
          size="small"
          value-format="YYYY-MM-DD"
          placeholder="关注到期提醒，选填"
          clearable
          class="event-card__control"
        />
      </div>

      <div class="event-card__row">
        <span class="event-card__label">等级</span>
        <el-select v-model="form.level" size="small" class="event-card__control">
          <el-option label="高" value="HIGH" />
          <el-option label="中" value="MEDIUM" />
          <el-option label="低" value="LOW" />
        </el-select>
      </div>

      <div class="event-card__row event-card__row--block">
        <span class="event-card__label">事件详情</span>
        <el-input
          v-model="form.content"
          type="textarea"
          :rows="2"
          size="small"
          maxlength="500"
          placeholder="选填"
        />
      </div>

      <div v-if="stockCodes.length" class="event-card__stocks">
        关联股票：
        <el-tag v-for="code in stockCodes" :key="code" size="small" effect="plain">{{ code }}</el-tag>
      </div>
    </div>

    <div class="event-card__actions">
      <span class="event-card__hint">{{ invalidHint }}</span>
      <el-button size="small" :loading="busy" @click="emit('cancel')">取消</el-button>
      <el-button size="small" type="primary" :loading="busy" :disabled="!canConfirm" @click="submit">
        确认
      </el-button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { reactive, computed, watch } from 'vue'

const props = defineProps<{
  draft: Record<string, any>
  busy?: boolean
}>()

const emit = defineEmits<{
  (e: 'confirm', draft: Record<string, any>): void
  (e: 'cancel'): void
}>()

const LEVELS = ['HIGH', 'MEDIUM', 'LOW']

const form = reactive({
  title: '',
  occurredAt: '',
  followExpireAtDate: '',
  level: 'MEDIUM',
  content: '',
})

const stockCodes = computed(() =>
  Array.isArray(props.draft?.stockCodes) ? props.draft.stockCodes.map((item: any) => String(item)) : [],
)

/** 外部草稿（首帧/切换卡片/刷新会话恢复）同步到表单 */
function applyDraft() {
  const draft = props.draft || {}
  form.title = String(draft.title ?? '')
  form.occurredAt = String(draft.occurredAt ?? '')
  form.followExpireAtDate = String(draft.followExpireAt ?? '').slice(0, 10)
  form.level = LEVELS.includes(String(draft.level)) ? String(draft.level) : 'MEDIUM'
  form.content = String(draft.content ?? '')
}

watch(() => props.draft, applyDraft, { immediate: true, deep: true })

const canConfirm = computed(() => Boolean(form.title.trim() && form.occurredAt))
const invalidHint = computed(() => {
  if (!form.title.trim()) return '请填写事件标题'
  if (!form.occurredAt) return '请选择发生时间'
  return ''
})

function submit() {
  if (!canConfirm.value) return
  emit('confirm', {
    title: form.title.trim(),
    occurredAt: form.occurredAt,
    // 日期选择器只到天，补 00:00:00 与后端 DATETIME 对齐
    followExpireAt: form.followExpireAtDate ? `${form.followExpireAtDate} 00:00:00` : null,
    level: form.level,
    content: form.content.trim() || null,
    stockCodes: stockCodes.value,
  })
}
</script>

<style scoped>
.event-card {
  margin: 8px 12px;
  padding: 10px 12px;
  border: 1px solid #f3d19e;
  border-radius: 10px;
  background: #fdf6ec;
  flex-shrink: 0;
}
.event-card__head {
  font-size: 13px;
  font-weight: 600;
  color: #b88230;
  margin-bottom: 8px;
}
.event-card__form {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.event-card__row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.event-card__row--block {
  align-items: flex-start;
}
.event-card__label {
  width: 56px;
  flex-shrink: 0;
  font-size: 12px;
  color: #7a5b24;
  line-height: 24px;
}
.event-card__control {
  flex: 1;
  min-width: 0;
  width: 100%;
}
.event-card__stocks {
  font-size: 12px;
  color: #7a5b24;
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}
.event-card__actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  margin-top: 8px;
}
.event-card__hint {
  margin-right: auto;
  font-size: 11px;
  color: #d48806;
}
</style>
