import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import {
  listConversations,
  createConversation,
  getConversation,
  updateConversation,
  deleteConversation,
  askStream,
  type ChatConversation,
  type ChatMessage,
  type ChatContextSummary,
} from '@/api/chat'

/**
 * AI 聊天状态
 * 会话列表 / 当前会话消息 / 流式状态，全部收敛在这里，组件只负责渲染
 */
export const useChatStore = defineStore('chat', () => {
  /** 面板是否展开 */
  const visible = ref(false)
  const conversations = ref<ChatConversation[]>([])
  const currentUuid = ref<string | null>(null)
  const messages = ref<ChatMessage[]>([])
  const loading = ref(false)
  const streaming = ref(false)
  /** 本次回答注入的数据摘要（折叠展示「这次用了什么数据」） */
  const currentContext = ref<ChatContextSummary | null>(null)
  const errorMsg = ref('')

  let controller: AbortController | null = null

  const currentConversation = computed(
    () => conversations.value.find((c) => c.uuid === currentUuid.value) || null,
  )

  /** 当前绑定的标的 */
  const boundStock = computed(() => {
    const c = currentConversation.value
    if (c?.stockCode) return { code: c.stockCode, name: c.stockName || c.stockCode }
    return null
  })

  function toggle() {
    visible.value = !visible.value
    if (visible.value) {
      // 首次打开时拉一次列表；没有会话就建一个空的，用户可以直接问
      void initIfNeeded()
    }
  }

  function close() {
    visible.value = false
  }

  let inited = false
  async function initIfNeeded() {
    if (inited) return
    inited = true
    await loadConversations()
    if (!currentUuid.value) {
      if (conversations.value.length) {
        await selectConversation(conversations.value[0].uuid)
      } else {
        await createNew()
      }
    }
  }

  async function loadConversations() {
    const res = await listConversations(1, 50)
    if (res.code === 0 && res.data) {
      conversations.value = res.data.list || []
    }
  }

  async function createNew() {
    const res = await createConversation({})
    if (res.code === 0 && res.data) {
      conversations.value.unshift(res.data)
      currentUuid.value = res.data.uuid
      messages.value = []
      currentContext.value = null
      errorMsg.value = ''
      return res.data
    }
    throw new Error(res.message || '新建会话失败')
  }

  async function selectConversation(uuid: string) {
    currentUuid.value = uuid
    currentContext.value = null
    errorMsg.value = ''
    loading.value = true
    try {
      const res = await getConversation(uuid, 50)
      if (res.code === 0 && res.data) {
        messages.value = res.data.messages || []
      }
    } finally {
      loading.value = false
    }
  }

  async function removeConversation(uuid: string) {
    await deleteConversation(uuid)
    conversations.value = conversations.value.filter((c) => c.uuid !== uuid)
    if (currentUuid.value === uuid) {
      currentUuid.value = null
      messages.value = []
      if (conversations.value.length) await selectConversation(conversations.value[0].uuid)
      else await createNew()
    }
  }

  async function renameConversation(uuid: string, title: string) {
    const t = title.trim()
    if (!t) return
    await updateConversation(uuid, { title: t })
    const item = conversations.value.find((c) => c.uuid === uuid)
    if (item) item.title = t
  }

  /** 绑定标的到当前会话（无会话时先建） */
  async function bindStock(stock: { code: string; name: string } | null) {
    if (!currentUuid.value) await createNew()
    if (!currentUuid.value) return
    await updateConversation(currentUuid.value, {
      stockCode: stock?.code ?? null,
      stockName: stock?.name ?? null,
    })
    const item = conversations.value.find((c) => c.uuid === currentUuid.value)
    if (item) {
      item.stockCode = stock?.code ?? null
      item.stockName = stock?.name ?? null
    }
  }

  /** 发送提问（流式） */
  async function send(question: string) {
    const text = question.trim()
    if (!text || streaming.value) return
    errorMsg.value = ''

    if (!currentUuid.value) await createNew()
    const uuid = currentUuid.value
    if (!uuid) return

    // 本地先落两条消息，用户能立刻看到自己的问题和「正在思考」
    messages.value.push({
      id: -1,
      uuid: `local-user-${Date.now()}`,
      role: 'user',
      content: text,
      status: 'success',
      contextSummary: null,
      agentName: null,
      modelName: null,
      durationMs: null,
      feedback: 0,
      createdAt: new Date().toISOString(),
    })
    messages.value.push({
      id: -2,
      uuid: `local-ai-${Date.now()}`,
      role: 'assistant',
      content: '',
      status: 'streaming',
      contextSummary: null,
      agentName: null,
      modelName: null,
      durationMs: null,
      feedback: 0,
      createdAt: new Date().toISOString(),
      pending: true,
    })
    const aiIndex = messages.value.length - 1

    streaming.value = true
    currentContext.value = null
    controller = new AbortController()

    try {
      await askStream(
        uuid,
        text,
        {
          onMeta: (meta) => {
            const m = messages.value[aiIndex]
            if (m) {
              m.uuid = meta.messageUuid
              m.agentName = meta.agentName || null
              m.modelName = meta.modelName || null
            }
          },
          onContext: (ctx) => {
            currentContext.value = ctx
            const m = messages.value[aiIndex]
            if (m) m.contextSummary = ctx
          },
          onDelta: (chunk) => {
            const m = messages.value[aiIndex]
            if (m) m.content += chunk
          },
          onDone: (result) => {
            const m = messages.value[aiIndex]
            if (m) {
              m.status = result?.status === 'aborted' ? 'aborted' : 'success'
              m.durationMs = result?.durationMs ?? null
              m.pending = false
            }
          },
          onError: (message) => {
            const m = messages.value[aiIndex]
            if (m) {
              m.status = 'error'
              m.pending = false
              m.content = m.content || `生成失败：${message}`
            }
            errorMsg.value = message
          },
        },
        controller.signal,
      )
    } catch (e: any) {
      const aborted = e?.name === 'AbortError'
      const m = messages.value[aiIndex]
      if (m) {
        m.status = aborted ? 'aborted' : 'error'
        m.pending = false
        if (!m.content) m.content = aborted ? '（已停止）' : `生成失败：${e?.message || '未知错误'}`
      }
      if (!aborted) errorMsg.value = e?.message || '生成失败'
    } finally {
      streaming.value = false
      controller = null
      const m = messages.value[aiIndex]
      if (m) m.pending = false
      // 标题和消息数由后端更新，这里刷新一下列表
      void loadConversations()
    }
  }

  /** 停止生成 */
  function stop() {
    controller?.abort()
    controller = null
    streaming.value = false
  }

  return {
    visible,
    conversations,
    currentUuid,
    currentConversation,
    boundStock,
    messages,
    loading,
    streaming,
    currentContext,
    errorMsg,
    toggle,
    close,
    loadConversations,
    createNew,
    selectConversation,
    removeConversation,
    renameConversation,
    bindStock,
    send,
    stop,
  }
})
