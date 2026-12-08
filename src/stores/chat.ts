import { defineStore } from 'pinia'
import { ref, computed, shallowRef } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useReviewFlowStore } from '@/stores/reviewFlow'
import { useChatProactive } from '@/composables/useChatProactive'
import { track } from '@/utils/track'
import {
  createChatUuid,
  createLocalMessageUuid,
  chatMessageStockCodes,
  shouldStartNewChatDay,
  normalizeChatError,
  isRetryableChatError,
} from '@/utils/chatConversation'
import {
  listConversations,
  createConversation,
  ensureStockConversation,
  getConversation,
  updateConversation,
  deleteConversation,
  askStream,
  confirmChat,
  type ChatConversation,
  type ChatMessage,
  type ChatContextSummary,
  type ChatRouteDecision,
  type ChatExecutionStep,
  type ChatConfirmation,
} from '@/api/chat'

/** 单请求状态机：同一时刻只允许一个 SSE 请求，所有回调按它做归属校验 */
export interface ActiveChatRequest {
  id: string
  epoch: number
  conversationUuid: string
  controller: AbortController
  aiMessageUuid: string
  userMessageUuid: string
  clientRequestId: string
}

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
  /** streaming 由活动请求派生，避免旧请求 finally 误清新请求 */
  const activeRequest = shallowRef<ActiveChatRequest | null>(null)
  const streaming = computed(() => activeRequest.value !== null)
  const stopping = ref(false)
  const conversationsLoading = ref(false)
  const conversationPage = ref(1)
  const conversationTotal = ref<number | null>(null)
  /** 本次回答注入的数据摘要（折叠展示「这次用了什么数据」） */
  const currentContext = ref<ChatContextSummary | null>(null)
  const errorMsg = ref('')
  /** 本轮路由决策 / 执行步骤 / 待确认卡片 */
  const routeRef = ref<ChatRouteDecision | null>(null)
  const stepsRef = ref<ChatExecutionStep[]>([])
  const confirmationRef = ref<ChatConfirmation | null>(null)
  /** 个人复盘当前股票；只作为入口上下文，手动选择历史会话后不强制抢回 */
  const reviewStock = ref<{ code: string; name: string } | null>(null)
  /** 用户是否手动选择过历史/新会话；用于避免面板打开时覆盖其选择 */
  let manualConversationChoice = false
  /** 防止复盘页 watch 与面板打开同时创建同一只股票的会话 */
  let stockOpening: Promise<ChatConversation | null> | null = null
  let stockOpeningKey = ''

  let activeRequestSettled: Promise<void> | null = null

  /**
   * 当前内存数据属于哪个账号（user.id）
   *
   * 为什么需要：登录/退出在本项目里是 SPA 内跳转（router.push('/login')），
   * Pinia 单例不会随页面卸载而重建。上一个账号的会话列表和消息会留在内存里，
   * 新账号点开聊天窗时 inited 仍为 true，直接跳过加载 → 看到别人的对话内容。
   * 这里记下数据归属，账号一变就整体重建。
   */
  let ownerUserId: number | null = null
  /** 数据代次：reset 时自增，用来丢弃在途请求的迟到响应（防止旧账号数据回填） */
  let epoch = 0
  /** 是否已拉过会话列表（reset 时归零，新账号重新初始化） */
  let inited = false
  /** 会话详情选择代次，防止快速切会话时旧响应覆盖新会话 */
  let selectionId = 0
  let conversationLoadId = 0
  const CONVERSATION_PAGE_SIZE = 50

  const currentUserId = () => useAuthStore().user?.id ?? null

  /** 回调归属：请求、账号代次、当前会话和取消信号必须同时一致 */
  function isActiveRequest(request: ActiveChatRequest): boolean {
    return activeRequest.value?.id === request.id
      && request.epoch === epoch
      && request.conversationUuid === currentUuid.value
      && ownerUserId === currentUserId()
      && !request.controller.signal.aborted
  }

  /** 旧 finally 只允许清理自己，不能碰已经替换的新请求 */
  function ownsActiveRequest(request: ActiveChatRequest): boolean {
    return activeRequest.value?.id === request.id && request.epoch === epoch
  }

  function findMessage(uuid: string): ChatMessage | undefined {
    return messages.value.find((item) => item.uuid === uuid)
  }

  function clearCurrentConversationState() {
    currentContext.value = null
    errorMsg.value = ''
    routeRef.value = null
    stepsRef.value = []
    confirmationRef.value = null
  }

  /**
   * 清空聊天内存态（账号切换 / 登出时调用）
   * 只清内存，不发任何请求：新账号的会话列表由下一次 initIfNeeded 重新拉取
   */
  function reset() {
    epoch += 1
    selectionId += 1
    conversationLoadId += 1
    const request = activeRequest.value
    activeRequest.value = null
    activeRequestSettled = null
    request?.controller.abort()
    visible.value = false
    conversations.value = []
    currentUuid.value = null
    messages.value = []
    loading.value = false
    stopping.value = false
    conversationsLoading.value = false
    conversationPage.value = 1
    conversationTotal.value = null
    currentContext.value = null
    errorMsg.value = ''
    routeRef.value = null
    stepsRef.value = []
    confirmationRef.value = null
    reviewStock.value = null
    manualConversationChoice = false
    stockOpening = null
    stockOpeningKey = ''
    inited = false
    ownerUserId = null
  }

  const currentConversation = computed(
    () => conversations.value.find((c) => c.uuid === currentUuid.value) || null,
  )

  const hasMoreConversations = computed(() => {
    if (conversationTotal.value !== null) {
      return conversations.value.length < conversationTotal.value
    }
    // 旧后端没有 total 时按整页推断，仍可继续加载
    return conversations.value.length >= CONVERSATION_PAGE_SIZE * conversationPage.value
  })

  async function toggle() {
    visible.value = !visible.value
    if (visible.value) {
      // 首次打开时拉一次列表；个股复盘且用户未手动选历史时，固定进入该股会话
      await initIfNeeded()
      if (reviewStock.value && !manualConversationChoice
        && currentConversation.value?.stockCode !== reviewStock.value.code) {
        await openStockConversation(reviewStock.value.code, reviewStock.value.name, false).catch(() => null)
      }
    }
  }

  function close() {
    visible.value = false
  }

  async function initIfNeeded(selectInitial = true) {
    const uid = currentUserId()    // 换账号兜底：即使登出入口漏调 reset，这里也能保证只加载当前账号的数据
    if (inited && ownerUserId !== uid) reset()
    if (!inited) {
      inited = true
      ownerUserId = uid
      await loadConversations()
    }
    // 允许先用 selectInitial=false 只加载列表；之后用户打开面板时仍要补选会话
    if (selectInitial && !currentUuid.value) {
      // 个股复盘入口优先进入该股会话；普通入口仍恢复最近综合/历史会话
      if (reviewStock.value) {
        await openStockConversation(reviewStock.value.code, reviewStock.value.name, false)
      } else if (conversations.value.length) {
        await selectConversation(conversations.value[0].uuid)
      } else {
        await createNew()
      }
    }
  }

  async function loadConversations(page = 1, append = false) {
    if (conversationsLoading.value) return
    const myEpoch = epoch
    const loadId = ++conversationLoadId
    conversationsLoading.value = true
    try {
      const res = await listConversations(page, CONVERSATION_PAGE_SIZE)
      // 请求期间切换了账号或又发了新列表请求：这批数据直接丢弃
      if (myEpoch !== epoch || loadId !== conversationLoadId) return
      if (res.code === 0 && res.data) {
        const list = res.data.list || []
        if (append) {
          const existing = new Set(conversations.value.map((item) => item.uuid))
          conversations.value.push(...list.filter((item) => !existing.has(item.uuid)))
        } else {
          conversations.value = list
        }
        conversationPage.value = page
        conversationTotal.value = typeof res.data.total === 'number' ? res.data.total : null
      }
    } finally {
      if (myEpoch === epoch && loadId === conversationLoadId) {
        conversationsLoading.value = false
      }
    }
  }

  async function loadMoreConversations() {
    if (!hasMoreConversations.value || conversationsLoading.value) return
    await loadConversations(conversationPage.value + 1, true)
  }

  async function createNew(options?: { stockCode?: string; stockName?: string; manual?: boolean }) {
    await stopActiveRequest('switch')
    const fromUuid = currentUuid.value
    const myEpoch = epoch
    const mySelection = ++selectionId
    // 手动“新对话”仅在当前股票会话内继承标的；普通综合会话始终新建普通会话。
    // 自动发送时若尚无 currentUuid，send 已先按 reviewStock 进入股票会话。
    const stockCode = options && 'stockCode' in options
      ? options.stockCode
      : currentConversation.value?.stockCode
    const stockName = options?.stockName || currentConversation.value?.stockName || undefined
    const res = await createConversation(stockCode ? { stockCode, stockName } : {})
    if (myEpoch !== epoch || mySelection !== selectionId) return null
    if (res.code === 0 && res.data) {
      conversations.value.unshift(res.data)
      if (conversationTotal.value !== null) conversationTotal.value += 1
      currentUuid.value = res.data.uuid
      messages.value = []
      clearCurrentConversationState()
      if (options?.manual) manualConversationChoice = true
      track('chat_session_switch', { from: fromUuid, to: res.data.uuid, source: 'new' })
      return res.data
    }
    throw new Error(res.message || '新建会话失败')
  }

  /**
   * @param stockCode 当前个股代码；传入时只恢复属于该股的待确认卡，避免切股串单
   */
  async function selectConversation(uuid: string, stockCode?: string, force = false, manual = false) {
    if (uuid === currentUuid.value && !force) {
      if (manual) manualConversationChoice = true
      return
    }
    const fromUuid = currentUuid.value
    await stopActiveRequest('switch')
    const myEpoch = epoch
    const mySelection = ++selectionId
    currentUuid.value = uuid
    messages.value = []
    clearCurrentConversationState()
    loading.value = true
    try {
      const res = await getConversation(uuid, 50)
      // 快速切换时只让最后一次选择落地，避免旧会话响应覆盖新会话
      if (myEpoch !== epoch || mySelection !== selectionId || currentUuid.value !== uuid) return
      if (res.code === 0 && res.data) {
        messages.value = res.data.messages || []
        for (const item of messages.value) {
          if (item.status === 'error') {
            item.retryable = isRetryableChatError(item.errorMessage || item.content)
          }
        }
        // 刷新/重进会话：恢复未处理的确认卡片（按当前股票过滤，别股的卡不显示）
        const waitingMessage = [...messages.value]
          .reverse()
          .find((item) => {
            if (item.status !== 'waiting_approval' || !item.orchestration?.confirmation?.approvalId) return false
            if (!stockCode) return true
            return chatMessageStockCodes(item.orchestration).includes(stockCode)
          })
        confirmationRef.value = waitingMessage?.orchestration?.confirmation ?? null
        routeRef.value = waitingMessage?.orchestration?.route ?? null
        stepsRef.value = waitingMessage?.orchestration?.executions ?? []
      }
      if (manual) manualConversationChoice = true
      if (fromUuid !== uuid) {
        track('chat_session_switch', { from: fromUuid, to: uuid, source: 'select' })
      }
    } finally {
      // 只有还是同一次选择时才落 loading，避免旧请求把新会话的加载态提前关掉
      if (myEpoch === epoch && mySelection === selectionId) loading.value = false
    }
  }

  /**
   * 打开/进入某只股票的专属会话。
   * @param forceRefresh 主动提示已落库时必须为 true，否则同 UUID 会跳过详情刷新。
   * @param manual 是否用户手动选择；手动选择后不被复盘页 watch 抢回。
   */
  async function openStockConversation(stockCode: string, stockName?: string, forceRefresh = false, manual = false) {
    const code = String(stockCode || '').trim()
    if (!/^\d{6}$/.test(code)) return null
    const key = `${currentUserId()}:${code}:${stockName || ''}`
    if (stockOpening) {
      if (stockOpeningKey === key) return stockOpening
      await stockOpening.catch(() => null)
    }
    stockOpeningKey = key
    stockOpening = (async () => {
      const res = await ensureStockConversation({ stockCode: code, stockName })
      if (res.code !== 0 || !res.data) throw new Error(res.message || '打开股票对话失败')
      const conv = res.data
      const index = conversations.value.findIndex((item) => item.uuid === conv.uuid)
      if (index >= 0) conversations.value[index] = conv
      else conversations.value.unshift(conv)
      await selectConversation(conv.uuid, code, forceRefresh, manual)
      return conv
    })()
    try {
      return await stockOpening
    } finally {
      stockOpening = null
      stockOpeningKey = ''
    }
  }

  /** 个股复盘切换：只同步上下文；面板打开时才自动跟随，不主动弹出聊天窗 */
  async function setReviewStock(stock: { code: string; name: string } | null) {
    const code = String(stock?.code || '').trim()
    if (!/^\d{6}$/.test(code)) {
      reviewStock.value = null
      return
    }
    reviewStock.value = { code, name: String(stock?.name || '') }
    manualConversationChoice = false
    if (visible.value) {
      try {
        await openStockConversation(code, reviewStock.value.name, false)
      } catch {
        // 切换股票不能阻断复盘主流程；用户主动打开时会再次尝试并提示错误
      }
    }
  }

  /** 离开个股复盘：清除自动跟随上下文，但保留用户当前正在看的会话 */
  function clearReviewStock() {
    reviewStock.value = null
    manualConversationChoice = false
  }

  async function removeConversation(uuid: string) {
    if (uuid === currentUuid.value) await stopActiveRequest('switch')
    const myEpoch = epoch
    await deleteConversation(uuid)
    if (myEpoch !== epoch) return
    conversations.value = conversations.value.filter((c) => c.uuid !== uuid)
    if (conversationTotal.value !== null) conversationTotal.value = Math.max(0, conversationTotal.value - 1)
    if (currentUuid.value === uuid) {
      currentUuid.value = null
      messages.value = []
      clearCurrentConversationState()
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

  function reportChatError(request: ActiveChatRequest, message: string) {
    track('chat_error', {
      conversationUuid: request.conversationUuid,
      clientRequestId: request.clientRequestId,
      messageUuid: request.aiMessageUuid,
      error: message.slice(0, 200),
    })
  }

  /** 两阶段停止：这里只 abort + 等待，最终清理由请求自己的 finally 完成 */
  async function stopActiveRequest(_reason: 'user' | 'switch' | 'reset' = 'user') {
    const request = activeRequest.value
    if (!request) return
    if (!request.controller.signal.aborted) {
      stopping.value = true
      request.controller.abort()
    }
    const settled = activeRequestSettled
    if (settled) await settled
  }

  async function executeRequest(params: {
    conversationUuid: string
    question: string
    clientRequestId: string
    userMessage: ChatMessage
    aiMessage: ChatMessage
  }): Promise<{ targetConversation: ChatConversation; stock?: { code: string; name: string | null } } | null> {
    const request: ActiveChatRequest = {
      id: createChatUuid(),
      epoch,
      conversationUuid: params.conversationUuid,
      controller: new AbortController(),
      aiMessageUuid: params.aiMessage.uuid,
      userMessageUuid: params.userMessage.uuid,
      clientRequestId: params.clientRequestId,
    }
    let resolveSettled: () => void = () => {}
    const settled = new Promise<void>((resolve) => { resolveSettled = resolve })
    activeRequest.value = request
    activeRequestSettled = settled
    stopping.value = false
    currentContext.value = null
    routeRef.value = null
    stepsRef.value = []
    confirmationRef.value = null
    let errorTracked = false
    let mismatch: { targetConversation: ChatConversation; stock?: { code: string; name: string | null } } | null = null

    const markError = (rawMessage: unknown, payload?: any) => {
      if (!isActiveRequest(request)) return
      const message = normalizeChatError(rawMessage)
      const aiMessage = findMessage(request.aiMessageUuid)
      if (aiMessage) {
        aiMessage.status = 'error'
        aiMessage.pending = false
        aiMessage.errorMessage = message
        aiMessage.retryable = isRetryableChatError(message, payload)
      }
      errorMsg.value = message
      if (!errorTracked) {
        errorTracked = true
        reportChatError(request, message)
      }
    }

    try {
      await askStream(
        request.conversationUuid,
        params.question,
        {
          onMeta: (meta) => {
            if (!isActiveRequest(request)) return
            if (meta.conversationUuid && meta.conversationUuid !== request.conversationUuid) return
            const aiMessage = findMessage(request.aiMessageUuid)
            if (meta.userMessageUuid) {
              const userMessage = findMessage(request.userMessageUuid)
              if (userMessage) userMessage.uuid = meta.userMessageUuid
              request.userMessageUuid = meta.userMessageUuid
            }
            if (meta.clientRequestId) request.clientRequestId = meta.clientRequestId
            if (aiMessage && meta.messageUuid) {
              aiMessage.uuid = meta.messageUuid
              aiMessage.agentName = meta.agentName || null
              aiMessage.modelName = meta.modelName || null
              aiMessage.clientRequestId = request.clientRequestId
              aiMessage.userMessageUuid = request.userMessageUuid
            }
            const userMessage = findMessage(request.userMessageUuid)
            if (userMessage) userMessage.clientRequestId = request.clientRequestId
            if (meta.messageUuid) request.aiMessageUuid = meta.messageUuid
          },
          onContext: (ctx) => {
            if (!isActiveRequest(request)) return
            currentContext.value = ctx
            const aiMessage = findMessage(request.aiMessageUuid)
            if (aiMessage) aiMessage.contextSummary = ctx
          },
          onRoute: (route) => {
            if (!isActiveRequest(request)) return
            routeRef.value = route
            const aiMessage = findMessage(request.aiMessageUuid)
            if (aiMessage) aiMessage.orchestration = { ...(aiMessage.orchestration || {}), route }
          },
          onStep: (step) => {
            if (!isActiveRequest(request)) return
            stepsRef.value.push(step)
            const aiMessage = findMessage(request.aiMessageUuid)
            if (aiMessage) {
              aiMessage.orchestration = {
                ...(aiMessage.orchestration || {}),
                executions: [...stepsRef.value],
              }
            }
          },
          onConfirm: (payload) => {
            if (!isActiveRequest(request)) return
            confirmationRef.value = payload
            const aiMessage = findMessage(request.aiMessageUuid)
            if (aiMessage) {
              aiMessage.orchestration = { ...(aiMessage.orchestration || {}), confirmation: payload }
            }
          },
          onDelta: (chunk) => {
            if (!isActiveRequest(request)) return
            const aiMessage = findMessage(request.aiMessageUuid)
            if (aiMessage) aiMessage.content += chunk
          },
          onDone: (result) => {
            if (!isActiveRequest(request)) return
            const aiMessage = findMessage(request.aiMessageUuid)
            if (!aiMessage) return
            const status = String(result?.status || 'success')
            aiMessage.status = status === 'aborted'
              ? 'aborted'
              : status === 'waiting_approval'
                ? 'waiting_approval'
                : status === 'cancelled'
                  ? 'cancelled'
                  : status === 'error'
                    ? 'error'
                    : 'success'
            if (status === 'error') {
              const message = normalizeChatError(result?.message || result?.error)
              aiMessage.errorMessage = message
              aiMessage.retryable = isRetryableChatError(message, result)
              errorMsg.value = message
              if (!errorTracked) {
                errorTracked = true
                reportChatError(request, message)
              }
            } else {
              aiMessage.errorMessage = null
              aiMessage.retryable = undefined
            }
            aiMessage.durationMs = result?.durationMs ?? null
            aiMessage.pending = false
          },
          onError: (message, payload) => markError(message, payload),
        },
        request.controller.signal,
        request.clientRequestId,
      )
    } catch (error: any) {
      const aborted = request.controller.signal.aborted || error?.name === 'AbortError'
      const businessData = error?.businessData
      if (!aborted && businessData?.reason === 'STOCK_CONVERSATION_MISMATCH' && businessData?.targetConversation) {
        mismatch = businessData
      } else if (!aborted) {
        markError(error?.message || '生成失败', error)
      }
    } finally {
      // 只有当前请求自己能收尾；旧 finally 不能清掉新请求的 controller/streaming
      if (ownsActiveRequest(request)) {
        const aiMessage = findMessage(request.aiMessageUuid)
        if (aiMessage?.status === 'streaming') {
          aiMessage.pending = false
          if (mismatch) {
            // 跨股预检未入库：立即收尾为已取消，随后由 send 移除乐观气泡并切换会话
            aiMessage.status = 'cancelled'
          } else if (request.controller.signal.aborted) {
            aiMessage.status = 'aborted'
          } else {
            aiMessage.status = 'error'
            aiMessage.errorMessage = '连接中断，请重试'
            aiMessage.retryable = true
            errorMsg.value = aiMessage.errorMessage
            if (!errorTracked) {
              errorTracked = true
              reportChatError(request, aiMessage.errorMessage)
            }
          }
        }
        activeRequest.value = null
        activeRequestSettled = null
        stopping.value = false
        if (request.epoch === epoch) void loadConversations().catch(() => {})
      }
      resolveSettled()
    }
    return mismatch
  }

  /**
   * 发送提问（流式）
   * @param options.crossStockRetry 仅内部跨股切换后重发使用，保证最多自动切换一次
   */
  async function send(question: string, options?: { crossStockRetry?: boolean }) {
    const text = question.trim()
    if (!text || streaming.value) return
    errorMsg.value = ''

    // 个股入口尚无会话时先进入股票会话；已有当前会话时尊重用户正在查看的历史会话
    if (!currentUuid.value && reviewStock.value) {
      await openStockConversation(reviewStock.value.code, reviewStock.value.name, false)
    }
    // 综合会话隔天自动开新；股票会话长期保留
    const lastMessageAt = messages.value[messages.value.length - 1]?.createdAt
    if (!currentUuid.value || shouldStartNewChatDay(currentConversation.value, lastMessageAt)) {
      const created = await createNew()
      if (!created) return
    }
    const uuid = currentUuid.value
    if (!uuid) return

    const clientRequestId = createChatUuid()
    const createdAt = new Date().toISOString()
    const userMessage: ChatMessage = {
      id: -1,
      uuid: createLocalMessageUuid('local-user'),
      role: 'user',
      content: text,
      status: 'success',
      contextSummary: null,
      agentName: null,
      modelName: null,
      durationMs: null,
      feedback: 0,
      createdAt,
      clientRequestId,
    }
    const aiMessage: ChatMessage = {
      id: -2,
      uuid: createLocalMessageUuid('local-ai'),
      role: 'assistant',
      content: '',
      status: 'streaming',
      contextSummary: null,
      agentName: null,
      modelName: null,
      durationMs: null,
      feedback: 0,
      createdAt,
      pending: true,
      clientRequestId,
      userMessageUuid: userMessage.uuid,
    }
    messages.value.push(userMessage, aiMessage)
    track('chat_send', { conversationUuid: uuid, clientRequestId })
    const mismatch = await executeRequest({
      conversationUuid: uuid,
      question: text,
      clientRequestId,
      userMessage,
      aiMessage,
    })
    // 后端在落库前发现“股票 A 会话明确问 B”：移除 A 中的乐观气泡，切到 B 后原样重发。
    if (mismatch && !options?.crossStockRetry) {
      messages.value = messages.value.filter((item) => item.uuid !== userMessage.uuid && item.uuid !== aiMessage.uuid)
      const target = mismatch.targetConversation
      if (target?.uuid) {
        if (!conversations.value.some((item) => item.uuid === target.uuid)) conversations.value.unshift(target)
        await selectConversation(target.uuid, target.stockCode || mismatch.stock?.code, true)
        manualConversationChoice = true
        await send(text, { crossStockRetry: true })
      }
    }
  }

  /** 失败重试：复用原用户消息与 clientRequestId，不重复插入用户气泡 */
  async function retryMessage(aiMessageUuid: string) {
    if (streaming.value) return
    const aiMessage = findMessage(aiMessageUuid)
    if (!aiMessage || aiMessage.role !== 'assistant' || aiMessage.status !== 'error' || aiMessage.retryable === false) return
    const messageIndex = messages.value.findIndex((item) => item.uuid === aiMessageUuid)
    const userMessage = (aiMessage.userMessageUuid ? findMessage(aiMessage.userMessageUuid) : undefined)
      || [...messages.value.slice(0, messageIndex)].reverse().find((item) => item.role === 'user')
    const uuid = currentUuid.value
    if (!userMessage || !uuid) return

    const clientRequestId = aiMessage.clientRequestId || userMessage.clientRequestId || createChatUuid()
    userMessage.clientRequestId = clientRequestId
    aiMessage.clientRequestId = clientRequestId
    aiMessage.userMessageUuid = userMessage.uuid
    aiMessage.content = ''
    aiMessage.status = 'streaming'
    aiMessage.pending = true
    aiMessage.errorMessage = null
    aiMessage.retryable = undefined
    aiMessage.durationMs = null
    aiMessage.orchestration = null
    errorMsg.value = ''
    track('chat_retry', { conversationUuid: uuid, clientRequestId, messageUuid: aiMessage.uuid })
    await executeRequest({
      conversationUuid: uuid,
      question: userMessage.content,
      clientRequestId,
      userMessage,
      aiMessage,
    })
  }

  /** 停止生成：等待真正收尾后调用方才算完成 */
  async function stop() {
    const request = activeRequest.value
    if (!request) return
    if (!request.controller.signal.aborted) {
      track('chat_stop', {
        conversationUuid: request.conversationUuid,
        clientRequestId: request.clientRequestId,
      })
    }
    await stopActiveRequest('user')
  }

  /** 关闭确认卡片（不改变后端状态） */
  function clearConfirmation() {
    confirmationRef.value = null
  }

  /**
   * 做T 写接口落库成功后通知列表页刷新
   *
   * 为什么需要：聊天窗是全局的，用户停在「日内做T」页面直接确认时，该页不会自己重载；
   * 而收盘后的自动轮询只在交易时段跑，结果就是要手动 F5 才看得到新记录。
   */
  const DOT_WRITE_TOOL_KEY = 'write.dot.createRecords'
  function notifyDoTRecordsChanged() {
    // 复盘页指标网格的「基数 / 做T数」是快照值，登记完必须重拉一次，
    // 不然要手动 F5 才看到做T数变化（之前只有「设为基数」会触发这个令牌）
    try {
      // 延迟取 store：聊天窗全局挂载，复盘 store 未必已创建
      useReviewFlowStore().bumpShareQtyRefresh()
    } catch {
      // 不在复盘流程里（或 store 未初始化）时忽略
    }
    try {
      window.dispatchEvent(new CustomEvent('qz:dot-records-changed'))
    } catch {
      // 非浏览器环境（测试/SSR）忽略
    }
  }

  /**
   * 这次确认是否会改动做T / 条件单数据。
   *
   * 主路径：聊天直连写接口 + 总工作流子流程确认卡，toolKey 都是 write.dot.createRecords。
   * 这里额外兜底：子流程查询不到时后端会把 toolKey 回退成总流程 key（不含 dot），
   * 此时靠 workflowKey / nodeKey / 表单标题 / 提示语里的「dot / 做T」也能认出来，
   * 免得换了工作流版本就漏发刷新事件。
   */
  function confirmationTouchesDoTRecords(conf: ChatConfirmation | null): boolean {
    if (!conf) return false
    if (String(conf.toolKey || '') === DOT_WRITE_TOOL_KEY) return true
    const markers = [
      conf.workflowKey,
      conf.summary?.workflowKey,
      conf.summary?.nodeKey,
      conf.formSchema?.title,
      conf.prompt,
    ]
    return markers.some((marker) => typeof marker === 'string' && /dot|做\s*T/i.test(marker))
  }

  /**
   * 确认/取消写接口确认单
   * payload 为通用动态表单回填结果（后端按工具 formSchema 白名单校验后落库）
   */
  async function confirmAction(action: 'approve' | 'reject', payload?: any) {
    const conf = confirmationRef.value
    const uuid = currentUuid.value
    if (!conf || !conf.approvalId || !uuid) throw new Error('当前没有待确认的操作')
    const touchesDoTRecords = confirmationTouchesDoTRecords(conf)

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
          await selectConversation(uuid, undefined, true)
          confirmationRef.value = null
        }
        if (touchesDoTRecords && action === 'approve') notifyDoTRecordsChanged()
        return {
          ...res,
          code: 0,
          data: { status: 'already_decided', content: '该操作已处理，已为你刷新最新结果' },
        } as any
      }
      throw new Error(message)
    }
    if (touchesDoTRecords && action === 'approve') notifyDoTRecordsChanged()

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

  const { promptHoldingChange, invalidatePendingForStock } = useChatProactive({
    getCurrentUuid: () => currentUuid.value,
    initIfNeeded,
    selectConversation,
    loadConversations,
    setVisible: (value) => { visible.value = value },
  })

  /**
   * 追加一条本地用户消息（不做任何请求）
   * 为什么：做T 卡片流程不走 SSE，但用户的指令仍要在会话里留一条气泡。
   */
  function appendLocalMessage(text: string) {
    const content = text.trim()
    if (!content) return
    messages.value.push({
      id: -1,
      uuid: createLocalMessageUuid('local-user'),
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

  /**
   * 追加一条本地 AI 提示并展开聊天面板（不做任何请求）
   * 用途：后台任务遇到不可跳过的致命错误时，在聊天窗给出可读的弹框式说明。
   */
  function appendLocalNotice(text: string) {
    const content = text.trim()
    if (!content) return
    messages.value.push({
      id: -1,
      uuid: createLocalMessageUuid('local-ai'),
      role: 'assistant',
      content,
      status: 'success',
      contextSummary: null,
      agentName: null,
      modelName: null,
      durationMs: null,
      feedback: 0,
      createdAt: new Date().toISOString(),
    })
    visible.value = true
  }

  return {
    visible,
    conversations,
    currentUuid,
    currentConversation,
    messages,
    loading,
    streaming,
    stopping,
    conversationsLoading,
    hasMoreConversations,
    currentContext,
    errorMsg,
    routeRef,
    stepsRef,
    confirmationRef,
    reviewStock,
    toggle,
    close,
    setReviewStock,
    clearReviewStock,
    openStockConversation,
    reset,
    loadConversations,
    loadMoreConversations,
    createNew,
    selectConversation,
    removeConversation,
    renameConversation,
    send,
    retryMessage,
    stop,
    confirmAction,
    clearConfirmation,
    appendLocalMessage,
    appendLocalNotice,
    promptHoldingChange,
    invalidatePendingForStock,
  }
})
