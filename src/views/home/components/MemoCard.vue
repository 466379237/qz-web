<!--
 * 首页-备忘录模块
 * 展示个人复盘「添加备忘」生成的未完成备忘（memos 表，is_done=0）
 * 支持添加 / 标记完成 / 删除；数据由本卡片自取（getMemos），不依赖首页 overview 聚合
-->
<template>
  <BaseCard title="备忘录" body-padding="0">
    <template #header>
      <el-tag size="small" :type="memos.length ? 'warning' : 'info'" effect="plain">共 {{ memos.length }} 项</el-tag>
      <el-button link type="primary" class="action-link" @click="openAddDialog">添加</el-button>
    </template>

    <div v-if="loading" class="memo-loading">
      <el-skeleton :rows="3" animated />
    </div>

    <div v-else-if="memos.length" class="memo-list">
      <div v-for="memo in memos" :key="memo.id" class="memo-item">
        <span class="memo-item__priority" :class="priorityClass(memo.priority)">{{ priorityLabel(memo.priority) }}</span>
        <div class="memo-item__main">
          <div class="memo-item__name">
            <span class="memo-item__title">{{ memo.title || '备忘' }}</span>
            <span v-if="memo.stockCode" class="memo-item__code">{{ memo.stockName || '' }} {{ memo.stockCode }}</span>
          </div>
          <div v-if="memo.content" class="memo-item__content">{{ memo.content }}</div>
          <div class="memo-item__meta">{{ formatDate(memo.createdAt) }}</div>
        </div>
        <div class="memo-item__actions">
          <el-button size="small" link type="success" @click="handleToggleDone(memo)">
            <el-icon><Check /></el-icon>完成
          </el-button>
          <el-button size="small" link type="danger" @click="handleDelete(memo)">删除</el-button>
        </div>
      </div>
    </div>
    <el-empty v-else description="暂无备忘录" :image-size="60" />

    <!-- 添加备忘弹窗 -->
    <el-dialog v-model="addVisible" title="添加备忘" width="420px" append-to-body>
      <el-form :model="addForm" :rules="addRules" ref="addFormRef" label-width="70px" size="small">
        <el-form-item label="优先级">
          <el-select v-model="addForm.priority" style="width: 100%;">
            <el-option label="高" :value="1" />
            <el-option label="中" :value="2" />
            <el-option label="低" :value="3" />
          </el-select>
        </el-form-item>
        <el-form-item label="标题" prop="title">
          <el-input v-model="addForm.title" placeholder="备忘标题（可选）" maxlength="50" />
        </el-form-item>
        <el-form-item label="内容" prop="content">
          <el-input v-model="addForm.content" type="textarea" :rows="3" placeholder="备忘内容（例如需关注的买入/卖出条件或待确认事项）" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button size="small" @click="addVisible = false">取消</el-button>
        <el-button size="small" type="primary" :loading="addSaving" @click="handleAddSave">保存</el-button>
      </template>
    </el-dialog>
  </BaseCard>
</template>

<script setup lang="ts">
defineOptions({ name: 'MemoCard' })

import { ref, reactive, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Check } from '@element-plus/icons-vue'
import { BaseCard } from '@/components/base'
import { getMemos, createMemo, toggleMemoDone, deleteMemo } from '@/api/memo'
import type { Memo } from '@/types'
import { formatDate } from '@/utils/format'

const loading = ref(true)
const memos = ref<Memo[]>([])

/** 加载未完成备忘（isDone=0） */
async function loadMemos() {
  loading.value = true
  try {
    const res = await getMemos({ isDone: 0, pageSize: 100 })
    if (res.code === 0) {
      memos.value = res.data?.list || []
    } else {
      ElMessage.error(res.message || '备忘录加载失败')
    }
  } catch {
    /* 错误已由 request 拦截器提示 */
  } finally {
    loading.value = false
  }
}

/** 标记完成/恢复未完成 */
async function handleToggleDone(memo: Memo) {
  try {
    const res = await toggleMemoDone(memo.id)
    if (res.code === 0) {
      if (res.data?.isDone) {
        // 标记为已完成：从未完成列表中移除
        memos.value = memos.value.filter((m) => m.id !== memo.id)
        ElMessage.success('已标记完成')
      }
    }
  } catch {
    /* 错误已提示 */
  }
}

/** 删除备忘（二次确认） */
async function handleDelete(memo: Memo) {
  try {
    await ElMessageBox.confirm(`确定删除备忘「${memo.title || '未命名'}」吗？`, '删除确认', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  try {
    const res = await deleteMemo(memo.id)
    if (res.code === 0) {
      memos.value = memos.value.filter((m) => m.id !== memo.id)
      ElMessage.success('已删除')
    }
  } catch {
    /* 错误已提示 */
  }
}

/* ===== 添加备忘弹窗 ===== */
const addVisible = ref(false)
const addSaving = ref(false)
const addFormRef = ref()
const addForm = reactive({ title: '', content: '', priority: 2 as 1 | 2 | 3 })
const addRules = {
  content: [{ required: true, message: '请输入备忘内容', trigger: 'blur' }],
}

function openAddDialog() {
  addForm.title = ''
  addForm.content = ''
  addForm.priority = 2
  addVisible.value = true
}

async function handleAddSave() {
  const ref = addFormRef.value
  if (!ref) return
  try {
    await ref.validate()
  } catch {
    ElMessage.warning('请填写备忘内容')
    return
  }
  addSaving.value = true
  try {
    const res = await createMemo({
      title: addForm.title.trim(),
      content: addForm.content.trim(),
      priority: addForm.priority,
    })
    if (res.code === 0) {
      addVisible.value = false
      ElMessage.success('备忘已保存')
      await loadMemos()
    }
  } catch {
    /* 错误已提示 */
  } finally {
    addSaving.value = false
  }
}

/* ===== 优先级文案/样式 ===== */
function priorityLabel(priority?: number): string {
  return { 1: '高', 2: '中', 3: '低' }[priority || 2] || '中'
}

function priorityClass(priority?: number): string {
  return { 1: 'memo-priority-high', 2: 'memo-priority-mid', 3: 'memo-priority-low' }[priority || 2] || 'memo-priority-mid'
}

onMounted(loadMemos)
</script>

<style scoped>
.memo-loading {
  padding: 4px 0;
}

.memo-list {
  padding: 4px 0;
}

.memo-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 8px 10px;
  border-bottom: 1px solid var(--border-light);
}

.memo-item:last-child {
  border-bottom: none;
}

.memo-item__priority {
  flex-shrink: 0;
  font-size: 12px;
  line-height: 18px;
  margin-top: 1px;
}

.memo-priority-high {
  color: var(--rise);
}

.memo-priority-mid {
  color: #f59e0b;
}

.memo-priority-low {
  color: var(--text-tertiary);
}

.memo-item__main {
  flex: 1;
  min-width: 0;
}

.memo-item__name {
  display: flex;
  align-items: baseline;
  gap: 6px;
}

.memo-item__title {
  font-weight: 500;
  font-size: 13px;
}

.memo-item__code {
  font-size: 12px;
  color: var(--text-secondary);
}

.memo-item__content {
  margin-top: 2px;
  font-size: 12px;
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.memo-item__meta {
  margin-top: 2px;
  font-size: 12px;
  color: var(--text-tertiary);
}

.memo-item__actions {
  flex-shrink: 0;
  display: flex;
  gap: 6px;
}
</style>