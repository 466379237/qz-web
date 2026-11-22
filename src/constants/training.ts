/**
 * 股感训练前端常量
 * 模式定义、状态文案、选项都从这里取，避免组件里散落字符串
 */
import type { TrainingMode, TrainingOrderStatus } from '@/types'

/** 六种条件单模式 */
export interface TrainingModeDef {
  key: TrainingMode
  no: string
  name: string
  /** 一句话说明（tab 下提示 / 速查卡） */
  desc: string
}

export const TRAINING_MODES: TrainingModeDef[] = [
  {
    key: 'grid',
    no: '01',
    name: '网格',
    desc: '以基准价为锚点，跌一格买入、涨一格卖出；成交后锚点移动到成交价。',
  },
  {
    key: 'tp_sl',
    no: '02',
    name: '止盈止损',
    desc: '绑定当前持仓成本，盈利达到止盈线或亏损达到止损线卖出；同日双触发先止损。',
  },
  {
    key: 'dip_buy',
    no: '03',
    name: '下跌买入',
    desc: '跌到目标价或较参考价回撤达设定幅度买入；重复模式需收盘重新站上触发价才再买。',
  },
  {
    key: 'rise_sell',
    no: '04',
    name: '上涨卖出',
    desc: '涨到目标价或较成本上涨达设定幅度卖出；一次性单会预留对应可卖持仓。',
  },
  {
    key: 'time',
    no: '05',
    name: '时间单',
    desc: '经过 N 个交易日或到达指定交易日执行，不判断价格；不设有效期。',
  },
  {
    key: 'daily_change',
    no: '06',
    name: '日涨跌幅',
    desc: '触发线每天按昨收重算：涨幅线 = 昨收×(1+阈值%)，跌幅线 = 昨收×(1−阈值%)。',
  },
]

/** 状态中文名 */
export const TRAINING_ORDER_STATUS_LABEL: Record<TrainingOrderStatus, string> = {
  pending: '待触发',
  working: '运行中',
  filled: '已成交',
  completed: '已完成',
  expired: '已过期',
  rejected: '已失败',
  cancelled: '已撤销',
  terminated: '已终止',
}

/** 有效期选项（0 = 训练结束前有效） */
export const TRAINING_VALID_DAY_OPTIONS = [
  { label: '1 个交易日', value: 1 },
  { label: '3 个交易日', value: 3 },
  { label: '5 个交易日', value: 5 },
  { label: '10 个交易日', value: 10 },
  { label: '训练结束前有效', value: 0 },
]

/** 训练区间长度 */
export const TRAINING_RANGE_OPTIONS = [
  { label: '20 个交易日', value: 20 },
  { label: '40 个交易日', value: 40 },
  { label: '60 个交易日', value: 60 },
]

/** 播放倍速 */
export const TRAINING_SPEED_OPTIONS = [0.5, 1, 2, 4]

/** 播放基准间隔（毫秒），实际间隔 = 基准 / 倍速 */
export const TRAINING_PLAY_BASE_MS = 1200
