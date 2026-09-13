/**
 * 个人复盘 5 个环节（固定顺序，进度条与页面渲染共用）
 * 下标 0-4 对应：渠道商股票判断 / 板块分析 / 个股分析 / 关注股票检查 / 渠道商股票检查
 */
export const REVIEW_PHASES = [
  { key: 'channelConfirm', label: '渠道商股票判断' },
  { key: 'sectorMa38', label: '板块分析' },
  { key: 'individual', label: '个股分析' },
  { key: 'watchlist', label: '关注股票检查' },
  { key: 'channelCheck', label: '渠道商股票检查' },
]