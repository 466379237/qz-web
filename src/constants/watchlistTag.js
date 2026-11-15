/**
 * 关注列表业务标识（watchlist.watch_tag）前端映射。
 * 与后端 qz-backend/src/constants/watchlistTag.ts 保持同一枚举值。
 */
export const WATCH_TAG_STOP_LOSS_BREAK = 'STOP_LOSS_BREAK'

export const WATCH_TAG_MAP = {
  [WATCH_TAG_STOP_LOSS_BREAK]: { label: '止损破位', type: 'danger' },
}

/** 标识文案（未知标识回退原值） */
export function watchTagLabel(tag) {
  return WATCH_TAG_MAP[tag]?.label || tag || ''
}

/** 标识标签配色（未知标识回退 info） */
export function watchTagType(tag) {
  return WATCH_TAG_MAP[tag]?.type || 'info'
}
