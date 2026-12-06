<!--
 * DictSelect 字典下拉选择器
 * 通过 dictKey 自动从数据字典加载选项并渲染 el-select
 * 支持 v-model 双向绑定，可独立使用
 * 支持 optionGroups 分组渲染（el-option-group）与选项副文案（description 小字说明）
-->
<template>
  <el-select
    v-model="value"
    :placeholder="placeholder"
    :clearable="clearable"
    :disabled="disabled"
    :size="size"
    :style="style"
    :loading="loading"
  >
    <!-- 分组模式：按 groupMap 把选项归入 el-option-group，未匹配值归入「其他」组兜底；组标题按信号方向染色凸出重点 -->
    <template v-if="groupedOptions.length">
      <el-option-group
        v-for="group in groupedOptions"
        :key="group.name"
        :label="group.name"
        :class="['dict-group--' + groupTone(group.name)]"
      >
        <el-option
          v-for="opt in group.options"
          :key="opt.value"
          :label="opt.label"
          :value="opt.value"
        >
          <div class="dict-option">
            <span class="dict-option__label">{{ opt.label }}</span>
            <span v-if="opt.description" class="dict-option__desc">{{ opt.description }}</span>
          </div>
        </el-option>
      </el-option-group>
    </template>
    <!-- 平铺模式：未配置分组时保持原样 -->
    <template v-else>
      <el-option
        v-for="opt in options"
        :key="opt.value"
        :label="opt.label"
        :value="opt.value"
      />
    </template>
  </el-select>
</template>

<script setup lang="ts">
import { computed, watch } from 'vue'
import { useDictOptions, loadDictOptions, getCachedDictOptions } from '@/composables/useDataDict'
import type { SelectOption } from './types'

/**
 * DictSelect 字典下拉选择器
 * @prop dictKey - 数据字典 key（必填）
 * @prop modelValue - v-model 绑定值
 * @prop groupMap - 选项分组映射（dictValue → 分组标题）；配置后按 el-option-group 分组渲染
 * @prop placeholder - 占位提示
 * @prop clearable - 是否可清空
 * @prop disabled - 是否禁用
 * @prop size - 尺寸
 * @prop width - 自定义宽度
 */
const props = withDefaults(defineProps<{
  dictKey: string
  modelValue?: string
  groupMap?: Record<string, string>
  placeholder?: string
  clearable?: boolean
  disabled?: boolean
  size?: 'small' | 'default' | 'large'
  width?: string
}>(), {
  clearable: true,
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const { options, loading } = useDictOptions(props.dictKey)

// dictKey 变化时重新加载字典选项（支持盈亏模式切换 pullback_line ↔ pullback_line_loss）
watch(() => props.dictKey, (newKey) => {
  if (!newKey) return
  loading.value = true
  loadDictOptions(newKey).finally(() => {
    options.value = getCachedDictOptions(newKey)
    loading.value = false
  })
})

const value = computed({
  get: () => props.modelValue ?? '',
  set: (val) => emit('update:modelValue', val),
})

const style = computed(() => props.width ? { width: props.width } : { width: '100%' })

/**
 * 分组计算：按 groupMap 归组，组顺序按首次出现顺序（即调用方配置顺序），「其他」组兜底排最后
 * 未配置 groupMap 时返回空数组，模板走平铺分支
 */
const groupedOptions = computed<{ name: string; options: SelectOption[] }[]>(() => {
  if (!props.groupMap || !options.value.length) return []
  const buckets = new Map<string, SelectOption[]>()
  for (const opt of options.value) {
    const name = props.groupMap[opt.value] ?? '其他'
    if (!buckets.has(name)) buckets.set(name, [])
    buckets.get(name)!.push(opt)
  }
  // 「其他」是兜底组，固定排到最后，其余保持配置顺序
  const names = [...buckets.keys()].filter(n => n !== '其他')
  if (buckets.has('其他')) names.push('其他')
  return names.map(name => ({ name, options: buckets.get(name)! }))
})

/**
 * 分组标题色调：按信号方向映射（A股红涨绿跌习惯，色值取全局涨跌色变量）
 * 看多→bull(红) / 看空→bear(绿) / 其余→neutral(灰)
 */
const groupTone = (name: string): 'bull' | 'bear' | 'neutral' => {
  if (name.includes('多') || name.includes('涨')) return 'bull'
  if (name.includes('空') || name.includes('跌')) return 'bear'
  return 'neutral'
}
</script>

<style scoped>
/* 选项两行布局：主词 + 灰色小字副文案（行距/字号在下方全局块统一控制，弹层在 body 上） */
.dict-option {
  display: flex;
  flex-direction: column;
}
</style>

<!-- 下拉面板挂在 body 弹层，scoped 样式无法命中，需全局样式（类名带组件前缀避免污染） -->
<style>
.dict-option {
  display: flex;
  flex-direction: column;
  /* 压缩两行排版的行距，降低整体密度 */
  line-height: 1.25;
  padding: 2px 0;
}
.dict-option__label {
  /* 主词：13px 中等深度，与副文案拉开层级 */
  font-size: 13px;
  font-weight: 500;
  color: #303133;
}
.dict-option__desc {
  /* 副文案：11px 浅灰明显退后，只作辅助说明 */
  font-size: 11px;
  font-weight: 400;
  color: #a8abb2;
  white-space: normal;
  max-width: 340px;
}
/* 分组标题：按信号方向染色凸出重点（涨跌色取全局变量，A股红涨绿跌） */
.dict-group--bull .el-select-group__title {
  color: var(--rise, #f65159);
  font-size: 12px;
  font-weight: 600;
}
.dict-group--bear .el-select-group__title {
  color: var(--fall, #1ebf6f);
  font-size: 12px;
  font-weight: 600;
}
.dict-group--neutral .el-select-group__title {
  color: #909399;
  font-size: 12px;
  font-weight: 600;
}
/* 组与组之间留出呼吸感 */
.dict-group--bull .el-select-group,
.dict-group--bear .el-select-group,
.dict-group--neutral .el-select-group {
  padding-top: 4px;
}
</style>
