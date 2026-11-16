<!--
 * 数据源新增 / 编辑弹窗
 * 新增：只能从服务端 adapter 目录选择（不支持在页面上发明新协议）
 * 编辑：source_key 不可改，其余源级参数可改（顺序由工作流决定，这里没有排序字段）
-->
<template>
  <el-dialog
    :model-value="modelValue"
    :title="isCreate ? '新增数据源' : '编辑数据源'"
    width="560px"
    destroy-on-close
    @update:model-value="(v: boolean) => emit('update:modelValue', v)"
  >
    <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
      <el-form-item label="数据源" prop="sourceKey">
        <el-select
          v-model="form.sourceKey"
          :disabled="!isCreate"
          placeholder="从已实现的 adapter 目录选择"
          style="width: 100%;"
          @change="handleCatalogChange"
        >
          <el-option
            v-for="item in selectableCatalog"
            :key="item.sourceKey"
            :label="`${item.sourceName}（${item.sourceKey}）`"
            :value="item.sourceKey"
          />
        </el-select>
        <div class="tip-text">新增新协议需要先开发 adapter，页面只能注册已实现的源</div>
      </el-form-item>

      <el-form-item label="名称" prop="sourceName">
        <el-input v-model="form.sourceName" maxlength="64" placeholder="中文展示名" />
      </el-form-item>

      <el-form-item label="分类" prop="category">
        <el-select v-model="form.category" style="width: 100%;">
          <el-option label="实时行情 QUOTE" value="QUOTE" />
          <el-option label="日K KLINE" value="KLINE" />
          <el-option label="板块 SECTOR" value="SECTOR" />
        </el-select>
      </el-form-item>

      <el-form-item label="等级" prop="level">
        <el-select v-model="form.level" style="width: 100%;">
          <el-option label="L1 权威" value="L1" />
          <el-option label="L2 实时" value="L2" />
          <el-option label="L3 延迟" value="L3" />
          <el-option label="L4 合成" value="L4" />
        </el-select>
      </el-form-item>

      <el-form-item label="主机">
        <el-input v-model="form.host" maxlength="128" placeholder="仅展示，不参与实际请求" />
      </el-form-item>

      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="超时(ms)" prop="timeoutMs">
            <el-input-number v-model="form.timeoutMs" :min="100" :max="60000" :step="500" style="width: 100%;" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="重试次数" prop="retryCount">
            <el-input-number v-model="form.retryCount" :min="0" :max="3" style="width: 100%;" />
          </el-form-item>
        </el-col>
      </el-row>

      <el-form-item label="说明">
        <el-input v-model="form.description" type="textarea" :rows="2" maxlength="255" />
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="emit('update:modelValue', false)">取消</el-button>
      <el-button type="primary" :loading="saving" @click="handleSubmit">保存</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
defineOptions({ name: 'DataSourceEditDialog' })

import { computed, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import {
  createDataSource,
  updateDataSource,
  type DataSourceCatalogItem,
  type DataSourceCategory,
  type DataSourceItem,
} from '@/api/dataSources'

const props = defineProps<{
  modelValue: boolean
  /** 编辑时传入；新增时为 null */
  row: DataSourceItem | null
  catalog: DataSourceCatalogItem[]
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'saved'): void
}>()

const formRef = ref<FormInstance>()
const saving = ref(false)
const isCreate = computed(() => !props.row)

const form = reactive({
  sourceKey: '',
  sourceName: '',
  category: 'QUOTE' as DataSourceCategory,
  level: 'L2',
  host: '',
  timeoutMs: 8000,
  retryCount: 0,
  description: '',
})

const rules: FormRules = {
  sourceKey: [{ required: true, message: '请选择数据源', trigger: 'change' }],
  sourceName: [{ required: true, message: '请输入名称', trigger: 'blur' }],
  category: [{ required: true, message: '请选择分类', trigger: 'change' }],
}

/** 新增时只展示「未注册」的源；编辑时固定当前源 */
const selectableCatalog = computed(() => {
  if (!isCreate.value) {
    const current = props.catalog.find((item) => item.sourceKey === props.row?.sourceKey)
    return current ? [current] : props.catalog.filter((item) => item.sourceKey === props.row?.sourceKey)
  }
  return props.catalog.filter((item) => !item.registered)
})

/** 选中目录项后带出默认元信息，减少手填 */
function handleCatalogChange(sourceKey: string) {
  const meta = props.catalog.find((item) => item.sourceKey === sourceKey)
  if (!meta) return
  form.sourceName = meta.sourceName
  form.category = meta.category
  form.level = meta.level
  form.host = meta.host
  form.description = meta.description
}

/** 打开时按模式回填 */
watch(
  () => props.modelValue,
  (visible) => {
    if (!visible) return
    if (props.row) {
      form.sourceKey = props.row.sourceKey
      form.sourceName = props.row.sourceName
      form.category = props.row.category
      form.level = props.row.level
      form.host = props.row.host ?? ''
      form.timeoutMs = props.row.timeoutMs
      form.retryCount = props.row.retryCount
      form.description = props.row.description ?? ''
    } else {
      form.sourceKey = ''
      form.sourceName = ''
      form.category = 'QUOTE'
      form.level = 'L2'
      form.host = ''
      form.timeoutMs = 8000
      form.retryCount = 0
      form.description = ''
    }
    formRef.value?.clearValidate()
  },
)

async function handleSubmit() {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return
  saving.value = true
  try {
    const payload = {
      sourceKey: form.sourceKey,
      sourceName: form.sourceName,
      category: form.category,
      level: form.level,
      host: form.host,
      timeoutMs: form.timeoutMs,
      retryCount: form.retryCount,
      description: form.description,
    }
    const res = isCreate.value
      ? await createDataSource(payload)
      : await updateDataSource(props.row!.id, payload)
    if (res?.code === 0) {
      ElMessage.success(isCreate.value ? '注册成功' : '更新成功')
      emit('saved')
      emit('update:modelValue', false)
    } else {
      ElMessage.error(res?.message || '保存失败')
    }
  } catch (error) {
    console.warn('[DataSourceEditDialog] 保存失败:', error)
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.tip-text {
  margin-top: 4px;
  font-size: 12px;
  color: var(--text-tertiary);
  line-height: 1.4;
}
</style>
