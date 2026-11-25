/**
 * 个人复盘 5 个环节（固定顺序，进度条与页面渲染共用）
 * 下标 0-4 对应：渠道商股票判断 / 个股分析 / 关注股票检查 / 渠道商股票检查 / 主动ETF
 * 注：原「板块分析」环节已迁至「投资板块」页（/investment/sectors），复盘流程不再包含板块环节
 */
export const REVIEW_PHASES = [
  { key: 'channelConfirm', label: '渠道商股票判断' },
  { key: 'individual', label: '个股分析' },
  { key: 'watchlist', label: '关注股票检查' },
  { key: 'channelCheck', label: '渠道商股票检查' },
  { key: 'activeEtf', label: '主动ETF' },
]