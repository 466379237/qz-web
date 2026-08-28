/**
 * 个人复盘 - 权威日K行情域
 * 从 usePersonalReview.js 抽离（拆分计划步骤 2）：
 * officialQuote 与今日涨跌文案，与 K 线图同源，保证同屏数据一致。
 */
import { ref, computed } from 'vue'
import { getStockKline } from '@/api/stockKline'

/**
 * @param {object} deps
 * @param {import('vue').ComputedRef<string>} deps.currentReviewDate 复盘日期（YYYY-MM-DD）
 */
export function useReviewQuote({ currentReviewDate }) {
  /**
   * 权威日K行情（与 K 线图同一接口）：{ close, changePct, tradeDate, volume } | null
   * 用于「今日涨跌」与 AI 面板涨跌幅同屏一致；失败时置 null，禁止用快照价凑数
   */
  const officialQuote = ref(null)
  /** 防止切换股票时旧请求回写 */
  let officialQuoteRequestId = 0

  /**
   * 从日K按复盘日计算收盘与涨跌幅（与后端 getClosePrice 口径一致）
   */
  function calcOfficialQuoteFromKlines(klines, targetDate) {
    if (!Array.isArray(klines) || klines.length === 0) return null
    const target = String(targetDate || '').slice(0, 10)
      || new Date().toISOString().slice(0, 10)
    let idx = -1
    for (let i = klines.length - 1; i >= 0; i--) {
      const d = String(klines[i]?.date || '').slice(0, 10)
      if (d && d <= target) {
        idx = i
        break
      }
    }
    if (idx < 0) return null
    const bar = klines[idx]
    const tradeDate = String(bar.date || '').slice(0, 10)
    const close = Number(bar.close)
    if (!tradeDate || !Number.isFinite(close) || close <= 0) return null
    const targetMs = Date.parse(`${target}T00:00:00`)
    const barMs = Date.parse(`${tradeDate}T00:00:00`)
    if (Number.isFinite(targetMs) && Number.isFinite(barMs) && targetMs - barMs > 14 * 24 * 3600 * 1000) {
      return null
    }
    const prevClose = idx > 0 ? Number(klines[idx - 1].close) : null
    const changePct = prevClose != null && Number.isFinite(prevClose) && prevClose > 0
      ? Number((((close - prevClose) / prevClose) * 100).toFixed(2))
      : null
    // 成交量单位为股（腾讯日K第6个字段），前端按 formatVolumeText 口径格式化展示
    return { close, changePct, tradeDate, volume: Number(bar.volume) }
  }

  /** 拉取权威日K并写入 officialQuote */
  async function loadOfficialQuote(stockCode) {
    const code = String(stockCode || '').trim()
    const reqId = ++officialQuoteRequestId
    if (!code) {
      officialQuote.value = null
      return
    }
    officialQuote.value = null
    try {
      const res = await getStockKline(code, 320)
      if (reqId !== officialQuoteRequestId) return
      if (res.code !== 0) {
        officialQuote.value = null
        return
      }
      const klines = res.data?.klines || []
      officialQuote.value = calcOfficialQuoteFromKlines(klines, currentReviewDate.value)
    } catch (e) {
      if (reqId !== officialQuoteRequestId) return
      console.error('加载权威日K失败', e)
      officialQuote.value = null
    }
  }

  /**
   * 今日涨跌文案（红涨绿跌）：权威日K changePct
   * 无有效涨跌幅时返回空串（不注入、不展示）
   */
  const todayChangeText = computed(() => {
    const pct = officialQuote.value?.changePct
    if (pct == null || !Number.isFinite(Number(pct))) return ''
    const ratio = Number(pct)
    const direction = ratio >= 0 ? '上涨' : '下跌'
    return `${direction} ${ratio >= 0 ? '+' : ''}${ratio.toFixed(2)}%`
  })

  return { officialQuote, loadOfficialQuote, todayChangeText }
}
