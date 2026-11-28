import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import {
  listConversations,
  createConversation,
  getConversation,
  updateConversation,
  deleteConversation,
  askStream,
  confirmChat,
  promptHoldingChange as promptHoldingChangeApi,
  type ChatConversation,
  type ChatMessage,
  type ChatContextSummary,
  type ChatRouteDecision,
  type ChatExecutionStep,
  type ChatConfirmation,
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
  /** 本轮路由决策 / 执行步骤 / 待确认卡片 */
  const routeRef = ref<ChatRouteDecision | null>(null)
  const stepsRef = ref<ChatExecutionStep[]>([])
  const confirmationRef = ref<ChatConfirmation | null>(null)

  let controller: AbortController | null = null
  /** 持股变动主动提示并发保护：同一「复盘日 + 股票」未返回前不重复请求 */
  const proactiveInflight = new Set<string>()

  const currentConversation = computed(
    () => conversations.value.find((c) => c.uuid === currentUuid.value) || null,
  )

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
      routeRef.value = null
      stepsRef.value = []
      confirmationRef.value = null
      return res.data
    }
    throw new Error(res.message || '新建会话失败')
  }

  async function selectConversation(uuid: string) {
    currentUuid.value = uuid
    currentContext.value = null
    errorMsg.value = ''
    routeRef.value = null
    stepsRef.value = []
    confirmationRef.value = null
    loading.value = true
    try {
      const res = await getConversation(uuid, 50)
      if (res.code === 0 && res.data) {
        messages.value = res.data.messages || []
        // 刷新/重进会话：恢复未处理的确认卡片
        const waitingMessage = [...messages.value]
          .reverse()
          .find((item) => item.status === 'waiting_approval' && item.orchestration?.confirmation?.approvalId)
        confirmationRef.value = waitingMessage?.orchestration?.confirmation ?? null
        routeRef.value = waitingMessage?.orchestration?.route ?? null
        stepsRef.value = waitingMessage?.orchestration?.executions ?? []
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

  /** 发送提问（流式） */
  async function send(question: string) {
    const text = question.trim()
    if (!text || streaming.value) return
    errorMsg.value = ''

    if (!currentUuid.value) await createNew()
    const uuid = currentUuid.value
    if (!uuid) return

    routeRef.value = null
    stepsRef.value = []
    confirmationRef.value = null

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
          onRoute: (route) => {
            routeRef.value = route
            const m = messages.value[aiIndex]
            if (m) m.orchestration = { ...(m.orchestration || {}), route }
          },
          onStep: (step) => {
            stepsRef.value.push(step)
            const m = messages.value[aiIndex]
            if (m) {
              m.orchestration = {
                ...(m.orchestration || {}),
                executions: [...stepsRef.value],
              }
            }
          },
          onConfirm: (payload) => {
            confirmationRef.value = payload
            const m = messages.value[aiIndex]
            if (m) {
              m.orchestration = { ...(m.orchestration || {}), confirmation: payload }
            }
          },
          onDelta: (chunk) => {
            const m = messages.value[aiIndex]
            if (m) m.content += chunk
          },
          onDone: (result) => {
            const m = messages.value[aiIndex]
            if (m) {
              const status = String(result?.status || 'success')
              m.status = status === 'aborted'
                ? 'aborted'
                : status === 'waiting_approval'
                  ? 'waiting_approval'
                  : status === 'cancelled'
                    ? 'cancelled'
                    : 'success'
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

  /** 关闭确认卡片（不改变后端状态） */
  function clearConfirmation() {
    confirmationRef.value = null
  }

  /**
   * 确认/取消写接口确认单
   * payload 为通用动态表单回填结果（后端按工具 formSchema 白名单校验后落库）
   */
  async function confirmAction(action: 'approve' | 'reject', payload?: any) {
    const conf = confirmationRef.value
    const uuid = currentUuid.value
    if (!conf || !conf.approvalId || !uuid) throw new Error('当前没有待确认的操作')

    const messageUuid = conf.messageUuid
      || [...messages.value].reverse().find((item) => item.role === 'assistant')?.uuid
      || ''
    const res = await confirmChat(uuid, conf.approvalId, {
      action,
      messageUuid,
      payload,
      kind: conf.kind,
    })
    if (res.code !== 0) {
      const message = String(res.message || '确认失败')
      // 待办已被其他窗口/入口处理：不再报错，直接关闭卡片并同步最新消息
      if (/待办已被处理|已超时|APPROVAL_ALREADY_DECIDED|APPROVAL_EXPIRED/.test(message)) {
        confirmationRef.value = null
        if (uuid) {
          await selectConversation(uuid)
          confirmationRef.value = null
        }
        return {
          ...res,
          code: 0,
          data: { status: 'already_decided', content: '该操作已处理，已为你刷新最新结果' },
        } as any
      }
      throw new Error(message)
    }

    const message = messages.value.find((item) => item.uuid === messageUuid)
    if (message) {
      message.content = res.data?.content || (action === 'reject' ? '已取消' : '已执行完成')
      message.status = action === 'reject' ? 'cancelled' : 'success'
      message.orchestration = {
        ...(message.orchestration || {}),
        confirmation: { ...(message.orchestration?.confirmation || conf), status: action === 'reject' ? 'cancelled' : 'approved' },
      }
    }
    // 已执行/已取消：动态确认卡片立即关闭，结果已写进消息正文
    confirmationRef.value = null
    // 总工作流可能还有下一层确认：后端会带回新的确认卡，直接续上
    if (res.data?.confirmation?.approvalId) {
      confirmationRef.value = res.data.confirmation
    }
    return res
  }

  /**
   * 主动推送「持股数量较上一交易日变动」提示（个人复盘进入个股页时调用）
   *
   * 返回值：
   *   - triggered：后端新建了带确认卡的消息，面板已展开；
   *   - handled：当日已推送过/已处理，前端不要再回退卖出弹窗；
   *   - none：未启用、无变动或接口失败，由调用方决定是否走原卖出弹窗兜底。
   */
  async function promptHoldingChange(params: {
    tradeDate: string
    stockCode: string
    reviewUuid?: string
  }): Promise<'triggered' | 'handled' | 'none'> {
    const key = `${params.tradeDate}:${params.stockCode}`
    if (proactiveInflight.has(key)) return 'none'
    proactiveInflight.add(key)
    try {
      await initIfNeeded()
      if (!currentUuid.value) await createNew()
      const uuid = currentUuid.value
      if (!uuid) return 'none'

      const res = await promptHoldingChangeApi({ conversationUuid: uuid, ...params })
      if (res.code !== 0 || !res.data) return 'none'
      const data = res.data
      if (!data.triggered && !data.handled) return 'none'

      const targetUuid = data.conversationUuid || uuid
      // 主动消息必须让用户看到：展开面板并重载会话（会恢复 waiting_approval 的确认卡）
      visible.value = true
      if (data.triggered || targetUuid !== currentUuid.value) {
        await selectConversation(targetUuid)
      } else {
        await loadConversations()
      }
      return data.triggered ? 'triggered' : 'handled'
    } catch {
      // 主动提示属增强能力，失败不能影响复盘主流程
      return 'none'
    } finally {
      proactiveInflight.delete(key)
    }
  }

  /**
   * 追加一条本地用户消息（不做任何请求）
   * 为什么：做T 卡片流程不走 SSE，但用户的指令仍要在会话里留一条气泡。
   */
  function appendLocalMessage(text: string) {
    const content = text.trim()
    if (!content) return
    messages.value.push({
      id: -1,
      uuid: `local-user-${Date.now()}`,
      role: 'user',
      content,
      status: 'success',
      contextSummary: null,
      agentName: null,
      modelName: null,
      durationMs: null,
      feedback: 0,
      createdAt: new Date().toISOString(),
    })
  }

  return {
    visible,
    conversations,
    currentUuid,
    currentConversation,
    messages,
    loading,
    streaming,
    currentContext,
    errorMsg,
    routeRef,
    stepsRef,
    confirmationRef,
    toggle,
    close,
    loadConversations,
    createNew,
    selectConversation,
    removeConversation,
    renameConversation,
    send,
    stop,
    confirmAction,
    clearConfirmation,
    appendLocalMessage,
    promptHoldingChange,
  }
})
