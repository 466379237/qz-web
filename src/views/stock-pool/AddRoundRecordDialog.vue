<!--
 * AddRoundRecordDialog 添加轮次记录弹窗
 * 通过 v-model 控制显隐，成功添加后 emit success 事件
-->
<template>
  <EditDialog
    v-model="visible"
    title="添加轮次记录"
    width="480px"
    submit-text="确定"
    :submitting="saving"
    @confirm="handleConfirm"
  >
    <template #form>
      <el-form :model="form" label-width="80px" size="small">
        <el-form-item label="轮次" required>
          <el-select v-model="form.roundNumber" placeholder="选择轮次" style="width: 120px;">
            <el-option v-for="n in roundOptions" :key="n" :label="`第${n}轮`" :value="n" />
          </el-select>
        </el-form-item>
        <el-form-item label="原因">
          <el-input v-model="form.reason" placeholder="本轮发起原因（可选）" type="textarea" :rows="3" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="form.note" placeholder="备注信息（可选）" type="textarea" :rows="3" />
        </el-form-item>
      </el-form>
    </template>
  </EditDialog>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { createRoundRecord } from '@/api/stockPool'
import { EditDialog } from '@/components/base'

const props = withDefaults(defineProps<{
  modelValue: boolean
  stockCode: string
  roundOptions: number[]
}>(), {
  modelValue: false,
  roundOptions: () => [1],
})

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  success: []
}>()

const visible = ref(false)
const saving = ref(false)

watch(() => props.modelValue, (v) => {
  visible.value = v
  if (v) form.value = getDefaultForm()
})

watch(visible, (v) => {
  emit('update:modelValue', v)
})

function getDefaultForm() {
  const maxRound = props.roundOptions.length > 0 ? Math.max(...props.roundOptions) : 0
  return { roundNumber: maxRound, reason: '', note: '' }
}

const form = ref(getDefaultForm())

/** 确认提交 - 由 EditDialog 的 @confirm 触发 */
async function handleConfirm() {
  if (!form.value.roundNumber && form.value.roundNumber !== 0) {
    ElMessage.warning('请选择轮次')
    return
  }
  if (!form.value.reason && !form.value.note) {
    ElMessage.warning('请填写原因或备注')
    return
  }
  saving.value = true
  try {
    await createRoundRecord(props.stockCode, {
      roundNumber: form.value.roundNumber,
      reason: form.value.reason || undefined,
      note: form.value.note || undefined,
    })
    ElMessage.success('添加成功')
    visible.value = false
    emit('success')
  } catch {
    ElMessage.error('添加失败')
  } finally {
    saving.value = false
  }
}
</script>
