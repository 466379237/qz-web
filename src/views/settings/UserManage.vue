<!--
 * 用户管理页（仅 SUPER_ADMIN）
 * 支持列表、新建、编辑、重置密码、删除
-->
<template>
  <ListPage>
    <template #search>
      <SearchBar
        :model="filters"
        :fields="searchFields"
        @search="handleSearch"
        @reset="handleReset"
      >
        <template #extra>
          <el-button type="primary" size="small" @click="openCreateDialog">新建账号</el-button>
        </template>
      </SearchBar>
    </template>

    <template #table>
      <BaseTable
        :columns="columns"
        :data="list"
        :loading="loading"
        show-actions
        action-width="240"
        :total="total"
        :page="page"
        :page-size="pageSize"
        @page-change="handlePageChange"
        @size-change="handleSizeChange"
      >
        <template #col-role="{ row }">
          <span :class="row.role === 'SUPER_ADMIN' ? 'badge-done' : 'badge-wait'">
            {{ roleLabel(row.role) }}
          </span>
        </template>
        <template #action="{ row }">
          <el-button size="small" type="primary" text @click="openEditDialog(row)">编辑</el-button>
          <el-button size="small" text @click="openResetPassword(row)">重置密码</el-button>
          <el-button
            size="small"
            type="danger"
            text
            :disabled="row.id === authStore.user?.id"
            @click="handleDelete(row)"
          >
            删除
          </el-button>
        </template>
      </BaseTable>
    </template>

    <template #dialog>
      <!-- 新建 / 编辑 -->
      <EditDialog
        v-model="formDialogVisible"
        :is-edit="isEditing"
        edit-title="编辑用户"
        create-title="新建账号"
        width="480px"
        :fields="formFields"
        :model="form"
        :rules="formRules"
        :submitting="saving"
        label-width="90px"
        @confirm="handleFormSave"
        @close="handleFormClosed"
      />

      <!-- 重置密码 -->
      <el-dialog v-model="resetDialogVisible" title="重置密码" width="420px" destroy-on-close @closed="resetPasswordForm">
        <p style="margin: 0 0 16px; color: var(--text-secondary); font-size: 13px;">
          为用户 <strong>{{ resetTarget?.username }}</strong> 设置新密码
        </p>
        <el-form ref="resetFormRef" :model="resetForm" :rules="resetRules" label-width="90px">
          <el-form-item label="新密码" prop="password">
            <el-input v-model="resetForm.password" type="password" show-password autocomplete="off" />
          </el-form-item>
          <el-form-item label="确认密码" prop="confirmPassword">
            <el-input v-model="resetForm.confirmPassword" type="password" show-password autocomplete="off" />
          </el-form-item>
        </el-form>
        <template #footer>
          <el-button @click="resetDialogVisible = false">取消</el-button>
          <el-button type="primary" :loading="resetSubmitting" @click="handleResetPassword">确定</el-button>
        </template>
      </el-dialog>
    </template>
  </ListPage>
</template>

<script setup lang="ts">
defineOptions({ name: 'SettingsUsers' })

import { ref, computed, onMounted, reactive } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'
import { useAuthStore } from '@/stores/auth'
import { getUserList, createUser, updateUser, resetUserPassword, deleteUser } from '@/api/user'
import { ListPage, SearchBar, EditDialog, BaseTable } from '@/components/base'
import type { FieldConfig, ColumnConfig } from '@/components/base'
import type { User, UserRole } from '@/types'

const authStore = useAuthStore()

const list = ref<User[]>([])
const loading = ref(false)
const filters = ref({ keyword: '' })
const page = ref(1)
const pageSize = ref(10)
const total = ref(0)

const searchFields: FieldConfig[] = [
  { prop: 'keyword', label: '关键词', type: 'input', placeholder: '用户名 / 显示名', width: '200px' },
]

const columns: ColumnConfig[] = [
  { prop: 'username', label: '用户名', minWidth: 120 },
  { prop: 'displayName', label: '显示名', minWidth: 120 },
  { prop: 'role', label: '角色', width: 140, align: 'center' },
  {
    prop: 'lastLoginAt',
    label: '最后登录',
    minWidth: 170,
    formatter: (row) => formatDateTime(row.lastLoginAt),
  },
  {
    prop: 'createdAt',
    label: '创建时间',
    minWidth: 170,
    formatter: (row) => formatDateTime(row.createdAt),
  },
]

function roleLabel(role: string) {
  return role === 'SUPER_ADMIN' ? '超级管理员' : '管理员'
}

function formatDateTime(value?: string | null) {
  if (!value) return '-'
  return value.replace('T', ' ').slice(0, 19)
}

async function loadData() {
  loading.value = true
  try {
    const res = await getUserList({
      page: page.value,
      pageSize: pageSize.value,
      keyword: filters.value.keyword || undefined,
    })
    list.value = res.data?.list || []
    total.value = res.data?.total || 0
  } catch {
    /* 错误已由拦截器提示 */
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  page.value = 1
  loadData()
}

function handleReset() {
  filters.value.keyword = ''
  page.value = 1
  loadData()
}

function handlePageChange(p: number) {
  page.value = p
  loadData()
}

function handleSizeChange(size: number) {
  pageSize.value = size
  page.value = 1
  loadData()
}

/* ---------- 新建 / 编辑 ---------- */
const formDialogVisible = ref(false)
const isEditing = ref(false)
const saving = ref(false)
const editingId = ref<number | null>(null)
const form = ref({
  username: '',
  password: '',
  displayName: '',
  role: 'ADMIN' as UserRole,
})

const formFields = computed<FieldConfig[]>(() => {
  const fields: FieldConfig[] = [
    {
      prop: 'username',
      label: '用户名',
      type: 'input',
      placeholder: '登录用户名',
      disabled: isEditing.value,
    },
    {
      prop: 'displayName',
      label: '显示名',
      type: 'input',
      placeholder: '界面显示名称',
    },
    {
      prop: 'role',
      label: '角色',
      type: 'select',
      options: [
        { label: '管理员（不可建号）', value: 'ADMIN' },
        { label: '超级管理员（可建号）', value: 'SUPER_ADMIN' },
      ],
    },
  ]
  if (!isEditing.value) {
    fields.splice(1, 0, {
      prop: 'password',
      label: '密码',
      type: 'input',
      placeholder: '不少于 6 位',
    })
  }
  return fields
})

const formRules = computed(() => {
  const rules: Record<string, any[]> = {
    username: [
      { required: true, message: '用户名不能为空', trigger: 'blur' },
      { pattern: /^[a-zA-Z0-9_]{2,32}$/, message: '2-32 位字母数字下划线', trigger: 'blur' },
    ],
    displayName: [{ required: true, message: '显示名不能为空', trigger: 'blur' }],
    role: [{ required: true, message: '请选择角色', trigger: 'change' }],
  }
  if (!isEditing.value) {
    rules.password = [
      { required: true, message: '密码不能为空', trigger: 'blur' },
      { min: 6, message: '密码长度不能少于 6 位', trigger: 'blur' },
    ]
  }
  return rules
})

function openCreateDialog() {
  isEditing.value = false
  editingId.value = null
  form.value = { username: '', password: '', displayName: '', role: 'ADMIN' }
  formDialogVisible.value = true
}

function openEditDialog(row: User) {
  isEditing.value = true
  editingId.value = row.id
  form.value = {
    username: row.username,
    password: '',
    displayName: row.displayName,
    role: (row.role as UserRole) || 'ADMIN',
  }
  formDialogVisible.value = true
}

function handleFormClosed() {
  editingId.value = null
}

async function handleFormSave() {
  saving.value = true
  try {
    if (isEditing.value && editingId.value != null) {
      await updateUser(editingId.value, {
        displayName: form.value.displayName,
        role: form.value.role,
      })
      ElMessage.success('更新成功')
    } else {
      await createUser({
        username: form.value.username,
        password: form.value.password,
        displayName: form.value.displayName,
        role: form.value.role,
      })
      ElMessage.success('创建成功')
    }
    formDialogVisible.value = false
    await loadData()
  } catch {
    /* 错误已由拦截器提示 */
  } finally {
    saving.value = false
  }
}

/* ---------- 重置密码 ---------- */
const resetDialogVisible = ref(false)
const resetSubmitting = ref(false)
const resetTarget = ref<User | null>(null)
const resetFormRef = ref<FormInstance>()
const resetForm = reactive({ password: '', confirmPassword: '' })
const resetRules: FormRules = {
  password: [
    { required: true, message: '请输入新密码', trigger: 'blur' },
    { min: 6, message: '密码长度不能少于 6 位', trigger: 'blur' },
  ],
  confirmPassword: [
    { required: true, message: '请再次输入新密码', trigger: 'blur' },
    {
      validator: (_rule, value, callback) => {
        if (value !== resetForm.password) callback(new Error('两次输入的密码不一致'))
        else callback()
      },
      trigger: 'blur',
    },
  ],
}

function openResetPassword(row: User) {
  resetTarget.value = row
  resetForm.password = ''
  resetForm.confirmPassword = ''
  resetDialogVisible.value = true
}

function resetPasswordForm() {
  resetForm.password = ''
  resetForm.confirmPassword = ''
  resetFormRef.value?.clearValidate()
  resetTarget.value = null
}

async function handleResetPassword() {
  if (!resetFormRef.value || !resetTarget.value) return
  await resetFormRef.value.validate(async (valid) => {
    if (!valid) return
    resetSubmitting.value = true
    try {
      await resetUserPassword(resetTarget.value!.id, resetForm.password)
      ElMessage.success('密码重置成功')
      resetDialogVisible.value = false
    } catch {
      /* ignore */
    } finally {
      resetSubmitting.value = false
    }
  })
}

/* ---------- 删除 ---------- */
async function handleDelete(row: User) {
  try {
    await ElMessageBox.confirm(
      `确定删除用户「${row.username}」？此操作不可恢复。`,
      '删除确认',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' },
    )
    await deleteUser(row.id)
    ElMessage.success('删除成功')
    await loadData()
  } catch {
    /* 取消或失败 */
  }
}

onMounted(() => {
  loadData()
})
</script>
