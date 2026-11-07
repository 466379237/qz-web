<!--
  试运行确认（U2）

  为什么单独做确认弹窗：mode=live 会真实调用模型并产生成本，
  不能做成点一下就悄悄花钱；这里把「预计调用次数 / 生效上限 / 副作用范围」摊开给用户看。
-->
<template>
  <el-dialog
    :model-value="modelValue"
    title="确认真实试运行"
    width="560px"
    append-to-body
    @update:model-value="(v: boolean) => emit('update:modelValue', v)"
  >
    <el-alert type="warning" :closable="false" show-icon class="wf-trial-confirm__alert">
      <template #title>将真实调用模型并产生成本</template>
      <div class="wf-trial-confirm__alert-text">
        试运行会落一条 <b>TRIAL</b> 运行记录（不写业务正式数据）；如需零成本检查，请改用「校验」。
      </div>
    </el-alert>

    <el-descriptions :column="2" border size="small" class="wf-trial-confirm__desc">
      <el-descriptions-item label="预计 LLM 调用">
        {{ estimatedText }}
      </el-descriptions-item>
      <el-descriptions-item label="LLM 节点数">
        {{ stats?.llmNodeCount ?? '—' }}
      </el-descriptions-item>
      <el-descriptions-item label="节点 / 边">
        {{ stats ? `${stats.nodeCount} / ${stats.edgeCount}` : '—' }}
      </el-descriptions-item>
      <el-descriptions-item label="写节点数">
        {{ stats?.writeNodeCount ?? '—' }}
      </el-descriptions-item>
      <el-descriptions-item label="定义来源">
        {{ definitionSource === 'request' ? '当前画布（含未保存改动）' : '库中最新草稿' }}
      </el-descriptions-item>
      <el-descriptions-item label="调用上限">
        {{ limits ? `${limits.maxLlmCalls} 次` : '—' }}
      </el-descriptions-item>
      <el-descriptions-item label="成本上限" :span="2">
        {{ limits?.maxCostYuan != null ? `${limits.maxCostYuan} 元` : '未设置（受日配额的金额上限约束）' }}
      </el-descriptions-item>
    </el-descriptions>

    <div v-if="warnings.length" class="wf-trial-confirm__warnings">
      <div class="wf-trial-confirm__subtitle">后端提示</div>
      <ul>
        <li v-for="(item, index) in warnings" :key="index">{{ item }}</li>
      </ul>
    </div>

    <template #footer>
      <el-button @click="emit('update:modelValue', false)">取消</el-button>
      <el-button type="warning" @click="emit('confirm')">确认试运行（真实调用）</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { AiWorkflowTrialLimits, AiWorkflowTrialStats } from '@/types'

defineOptions({ name: 'TrialRunConfirmDialog' })

const props = defineProps<{
  modelValue: boolean
  stats: AiWorkflowTrialStats | null
  limits: AiWorkflowTrialLimits | null
  definitionSource: 'request' | 'draft'
  warnings: string[]
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'confirm'): void
}>()

/** 估算为 null 时如实说明「无法估算」，不编一个数字 */
const estimatedText = computed(() => {
  const calls = props.stats?.estimatedLlmCalls
  if (calls == null) return '无法估算（按上限执行）'
  const suffix = props.stats?.conservative ? '（保守估算）' : '（估算）'
  return `${calls} 次${suffix}`
})
</script>

<style scoped>
.wf-trial-confirm__alert {
  margin-bottom: 12px;
}
.wf-trial-confirm__alert-text {
  font-size: 12px;
  line-height: 1.7;
}
.wf-trial-confirm__warnings {
  margin-top: 12px;
  font-size: 12px;
  color: var(--el-text-color-regular);
}
.wf-trial-confirm__warnings ul {
  margin: 4px 0 0;
  padding-left: 18px;
  line-height: 1.7;
}
.wf-trial-confirm__subtitle {
  font-weight: 600;
  color: var(--el-text-color-primary);
}
</style>
