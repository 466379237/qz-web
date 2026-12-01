import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useReviewFlowStore } from '@/stores/reviewFlow'
import {
  listConversations,
  createConversation,
  getConversation,
  updateConversation,
  deleteConversation,
  askStream,
  confirmChat,
  promptHoldingChange as promptHoldingChangeApi,
  invalidatePendingCards as invalidatePendingCardsApi,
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

  const currentUserId = () => useAuthStore().user?.id ?? null

  /**
   * 清空聊天内存态（账号切换 / 登出时调用）
   * 只清内存，不发任何请求：新账号的会话列表由下一次 initIfNeeded 重新拉取
   */
  function reset() {
    epoch += 1
    controller?.abort()
    controller = null
    visible.value = false
    conversations.value = []
    currentUuid.value = null
    messages.value = []
    loading.value = false
    streaming.value = false
    currentContext.value = null
    errorMsg.value = ''
    routeRef.value = null
    stepsRef.value = []
    confirmationRef.value = null
    proactiveInflight.clear()
    inited = false
    ownerUserId = null
  }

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

  async function initIfNeeded() {
    const uid = currentUserId()    // 换账号兜底：即使登出入口漏调 reset，这里也能保证只加载当前账号的数据
    if (inited && ownerUserId !== uid) reset()
    if (inited) return
    inited = true
    ownerUserId = uid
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
    const myEpoch = epoch
    const res = await listConversations(1, 50)
    // 请求期间切换了账号：这批数据属于上一个账号，直接丢弃
    if (myEpoch !== epoch) return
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

  /** 从消息编排里取出涉及的股票代码（做T卡可能在 records[] 或 route.args.stockCode） */
  function messageStockCodes(orch: Record<string, any> | null): string[] {
    const o = orch ?? {}
    const codes: string[] = []
    const push = (v: any) => {
      const s = String(v ?? '').trim()
      if (/^\d{6}$/.test(s)) codes.push(s)
    }
    push(o?.proactive?.stockCode)
    push(o?.route?.args?.stockCode)
    const records = o?.route?.args?.records
    if (Array.isArray(records)) records.forEach((r: any) => push(r?.stockCode))
    return codes
  }

  /**
   * @param stockCode 当前个股代码；传入时只恢复属于该股的待确认卡，避免切股串单
   */
  async function selectConversation(uuid: string, stockCode?: string) {
    const myEpoch = epoch
    currentUuid.value = uuid
    currentContext.value = null
    errorMsg.value = ''
    routeRef.value = null
    stepsRef.value = []
    confirmationRef.value = null
    loading.value = true
    try {
      const res = await getConversation(uuid, 50)
      // 请求期间切换了账号：消息属于上一个账号，丢弃
      if (myEpoch !== epoch) return
      if (res.code === 0 && res.data) {
        messages.value = res.data.messages || []
        // 刷新/重进会话：恢复未处理的确认卡片（按当前股票过滤，别股的卡不显示）
        const waitingMessage = [...messages.value]
          .reverse()
          .find((item) => {
            if (item.status !== 'waiting_approval' || !item.orchestration?.confirmation?.approvalId) return false
            if (!stockCode) return true
            return messageStockCodes(item.orchestration).includes(stockCode)
          })
        confirmationRef.value = waitingMessage?.orchestration?.confirmation ?? null
        routeRef.value = waitingMessage?.orchestration?.route ?? null
        stepsRef.value = waitingMessage?.orchestration?.executions ?? []
      }
    } finally {
      // 只有还是同一代数据时才落 loading，避免旧请求把新账号的加载态提前关掉
      if (myEpoch === epoch) loading.value = false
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
    const myEpoch = epoch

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
      // 中途切换账号时 reset 已经接管了状态，不要再把旧一轮的结果写回去
      if (myEpoch === epoch) {
        streaming.value = false
        controller = null
        const m = messages.value[aiIndex]
        if (m) m.pending = false
        // 标题和消息数由后端更新，这里刷新一下列表
        void loadConversations()
      }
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
          await selectConversation(uuid)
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
        await selectConversation(targetUuid, params.stockCode)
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
   * 切股时作废指定股票遗留的待确认卡（后端收敛消息状态 + 让询问去重失效）。
   * 本地 ack 标记由 useHoldingChangeChatPrompt 负责清，那里才知道完整的 key。
   */
  async function invalidatePendingForStock(stockCode: string): Promise<boolean> {
    const code = String(stockCode || '')
    if (!/^\d{6}$/.test(code)) return false
    try {
      await initIfNeeded()
      const uuid = currentUuid.value
      if (!uuid) return false
      const res = await invalidatePendingCardsApi({ conversationUuid: uuid, stockCode: code })
      return res.code === 0 && !!res.data && !!(res.data.cancelled || res.data.inquiryInvalidated)
    } catch {
      // 作废属清理能力，失败不能影响切股主流程
      return false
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
    reset,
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
    invalidatePendingForStock,
  }
})
