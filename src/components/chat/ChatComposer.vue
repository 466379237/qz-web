<template>
  <footer class="chat-foot">
    <textarea
      ref="inputRef"
      :value="modelValue"
      class="chat-foot__input"
      rows="1"
      placeholder="说说你要问的股票或直接描述操作，如：闻泰做T卖了300股 12.26元（Enter 发送）"
      @input="onInput"
      @keydown.enter.exact.prevent="onEnter"
    />
    <div class="chat-foot__bar">
      <span class="chat-foot__hint">AI 回答仅供参考，不构成投资建议</span>
      <el-button v-if="streaming" size="small" :loading="stopping" @click="emit('stop')">
        {{ stopping ? '停止中…' : '停止' }}
      </el-button>
      <el-button v-else type="primary" size="small" :loading="sending" @click="emit('send')">发送</el-button>
    </div>
  </footer>
</template>

<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue'

defineOptions({ name: 'ChatComposer' })

const props = defineProps<{
  modelValue: string
  streaming: boolean
  stopping: boolean
  sending: boolean
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
  (e: 'send'): void
  (e: 'stop'): void
}>()

const inputRef = ref<HTMLTextAreaElement | null>(null)

/** textarea 随内容长高（1~5 行），先置 auto 再读 scrollHeight 才准确 */
function autoGrow() {
  const el = inputRef.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = `${Math.min(Math.max(el.scrollHeight, 38), 110)}px`
  el.style.overflowY = el.scrollHeight > 110 ? 'auto' : 'hidden'
}

function onInput(event: Event) {
  emit('update:modelValue', (event.target as HTMLTextAreaElement).value)
  autoGrow()
}

function onEnter() {
  if (!props.streaming) emit('send')
}

watch(() => props.modelValue, () => nextTick(autoGrow))
onMounted(() => nextTick(autoGrow))
</script>

<style scoped>
.chat-foot {
  border-top: 1px solid #f0f3f8;
  padding: 8px 12px 10px;
  flex-shrink: 0;
  background: #fff;
}
.chat-foot__input {
  width: 100%;
  min-height: 38px;
  max-height: 110px;
  resize: none;
  border: 1px solid #e4e9f2;
  border-radius: 8px;
  padding: 8px 10px;
  font-size: 13px;
  line-height: 1.6;
  color: #2b3244;
  outline: none;
  font-family: inherit;
  overflow-y: hidden;
  transition: border-color 0.15s;
  scrollbar-width: none;
}
.chat-foot__input::-webkit-scrollbar {
  display: none;
}
.chat-foot__input:focus {
  border-color: #9dbdff;
}
.chat-foot__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 6px;
}
.chat-foot__hint {
  font-size: 11px;
  color: #b9bfca;
}
</style>
