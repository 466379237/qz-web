/**
 * 新股/新债无行情确认
 *
 * 背景：上传快照 / 创建复盘时，后端按腾讯日K取官方收盘价。新股（申购代码）、
 * 新债（申购/中签未上市）天然没有 K 线，后端会返回 code=4093 + missingQuotes 清单。
 * 本模块负责识别该响应并弹出确认框；用户确认后由调用方带 newListingCodes 重试。
 */
import { h } from 'vue'
import { ElMessageBox } from 'element-plus'
import type { ApiResponse, MissingQuoteData, MissingQuoteItem } from '@/types'

/** 业务错误码：存在无行情证券，需用户确认是否新股/新债 */
const MISSING_QUOTE_CODE = 4093

const TYPE_LABEL: Record<MissingQuoteItem['securityType'], string> = {
  STOCK: '股票',
  ETF: 'ETF',
  CB: '可转债',
}

/** 从接口响应中取出无行情证券清单；非 4093 或无清单时返回 null */
export function getMissingQuotes(
  res: Pick<ApiResponse<any>, 'code' | 'data'> | null | undefined,
): MissingQuoteItem[] | null {
  if (!res || res.code !== MISSING_QUOTE_CODE) return null
  const items = (res.data as MissingQuoteData | null)?.missingQuotes
  return items && items.length ? items : null
}

/**
 * 弹出「发现新股/新债」确认框
 * @returns 确认时返回证券代码数组；取消/关闭返回 null
 */
export async function confirmNewListings(items: MissingQuoteItem[]): Promise<string[] | null> {
  // 用 VNode 渲染列表（不用 HTML 字符串，避免证券名称注入）
  const content = h('div', { style: 'line-height: 1.7;' }, [
    h('p', { style: 'margin: 0 0 8px;' }, '以下证券未获取到行情，可能为新股/新债（尚未上市）：'),
    h(
      'ul',
      { style: 'margin: 0 0 8px; padding-left: 18px;' },
      items.map((item) =>
        h(
          'li',
          { key: item.stockCode },
          `${item.stockCode} ${item.stockName}（${TYPE_LABEL[item.securityType] || '证券'}）` +
            `数量 ${item.quantity}，文本价 ${item.latestPrice}`,
        ),
      ),
    ),
    h(
      'p',
      { style: 'margin: 0; color: var(--el-text-color-secondary); font-size: 12px;' },
      '确认后按上传文本最新价计入（新债缺省面值 100）。',
    ),
  ])

  try {
    await ElMessageBox.confirm(content, '发现新股/新债', {
      confirmButtonText: '是，按新股/新债处理',
      cancelButtonText: '取消',
      type: 'warning',
      distinguishCancelAndClose: true,
    })
    return items.map((item) => item.stockCode)
  } catch {
    return null
  }
}
