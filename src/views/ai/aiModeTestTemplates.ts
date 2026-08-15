/**
 * AI 模式调试台 — 按模式名称提供的测试输入模板
 * 选择后写入「测试输入」，可再手工修改
 */

export interface AiModeTestTemplate {
  /** 下拉展示名 */
  label: string
  /** 填入测试输入的正文 */
  content: string
  /** 进入该模式时是否默认选中 */
  default?: boolean
}

/** 热点风向完整查询（与 hotspot.service 默认问句对齐） */
function hotspotFullQuery(periodLabel: string): string {
  return [
    `请按「${periodLabel}」周期完成热点风向查询：`,
    '1. 给出涨幅前10个板块（名称+涨跌幅），说明排名口径；',
    '2. 对涨幅前4个板块，各推荐约5只股票与约3只相关ETF（代码、名称、涨跌幅）；',
    '3. 中文回复，并在末尾尽量附上约定结构的 JSON。',
  ].join('\n')
}

const HOTSPOT_TEMPLATES: AiModeTestTemplate[] = [
  { label: '今天-完整查询', content: hotspotFullQuery('今天'), default: true },
  { label: '本周-完整查询', content: hotspotFullQuery('本周') },
  { label: '本月-完整查询', content: hotspotFullQuery('本月') },
  { label: '今天热门板块', content: '今天热门的板块是哪些' },
  { label: '热门 ETF', content: '最近比较热门的ETF' },
  {
    label: '今天-核对条数',
    content: '请按今天周期给出涨幅前10板块和前4板块推荐，核对条数',
  },
]

const STOCK_EVAL_TEMPLATES: AiModeTestTemplate[] = [
  {
    label: '测评中兴通讯',
    content: '请对股票 000063 中兴通讯 做测评，输出约定 JSON。',
    default: true,
  },
  {
    label: '测评贵州茅台',
    content: '请对股票 600519 贵州茅台 做测评，输出约定 JSON。',
  },
]

const HOLDING_TEMPLATES: AiModeTestTemplate[] = [
  {
    label: '单只持仓示例',
    content: '000063 | 中兴通讯 | 700 | 33.810 | 34.478',
    default: true,
  },
  {
    label: '多只持仓示例',
    content: [
      '000063 | 中兴通讯 | 700 | 33.810 | 34.478',
      '600519 | 贵州茅台 | 100 | 1650.00 | 1680.50',
    ].join('\n'),
  },
]

const WATCHLIST_TEMPLATES: AiModeTestTemplate[] = [
  {
    label: '购入检查-中兴',
    content: '关注股：000063 中兴通讯。请评估当前是否有购入必要，输出约定 JSON。',
    default: true,
  },
]

const WEEKLY_ANALYSIS_TEMPLATES: AiModeTestTemplate[] = [
  {
    label: '生成周分析报告',
    content: '请基于权威行情数据，按交易团队模式生成本周 A 股周度复盘与下周策略报告（决策摘要、五维数据、多空辩论、风险评级、个股分析、个股评分、下周操作策略），并只输出约定 JSON 结构。',
    default: true,
  },
]

const ETFIRST_TEMPLATES: AiModeTestTemplate[] = [
  {
    label: '查沪深300相关ETF',
    content: '查询沪深300相关 ETF 的规模、涨跌幅与溢折率，并按技能要求标注日期。',
    default: true,
  },
  {
    label: '查创业板指',
    content: '查询创业板指最新点位与涨跌幅，并标注数据日期。',
  },
]

const MULTI_AGENT_HOLDING_TEMPLATES: AiModeTestTemplate[] = [
  {
    label: '多角色持仓示例',
    content: '000063 | 中兴通讯 | 700 | 33.810 | 34.478',
    default: true,
  },
]

const GENERIC_TEMPLATES: AiModeTestTemplate[] = [
  {
    label: '自由输入说明',
    content: '请根据本模式说明，用自然语言描述你的测试问题。',
    default: true,
  },
]

/** modeName → 模板列表 */
const TEMPLATES_BY_MODE = new Map<string, AiModeTestTemplate[]>([
  ['热点风向查询', HOTSPOT_TEMPLATES],
  ['周分析', WEEKLY_ANALYSIS_TEMPLATES],
  ['股票测评查询', STOCK_EVAL_TEMPLATES],
  ['股票AI测评（多角色）', STOCK_EVAL_TEMPLATES],
  ['持仓智能分析（妙想金融）', HOLDING_TEMPLATES],
  ['关注股购入检查', WATCHLIST_TEMPLATES],
  ['首趋E指 ETF/指数查询', ETFIRST_TEMPLATES],
  ['多角色持仓分析（多头空头行业成交量）', MULTI_AGENT_HOLDING_TEMPLATES],
])

/** 股票 AI 多 Agent 等其它名称做宽松匹配 */
export function getAiModeTestTemplates(modeName: string | null | undefined): AiModeTestTemplate[] {
  const name = String(modeName || '').trim()
  if (!name) return GENERIC_TEMPLATES
  const exact = TEMPLATES_BY_MODE.get(name)
  if (exact) return exact
  if (name.includes('热点')) return HOTSPOT_TEMPLATES
  if (name.includes('股票测评') || name.includes('股票AI')) return STOCK_EVAL_TEMPLATES
  if (name.includes('多角色') || name.includes('多Agent') || name.includes('多头')) {
    return MULTI_AGENT_HOLDING_TEMPLATES
  }
  if (name.includes('持仓')) return HOLDING_TEMPLATES
  if (name.includes('关注股') || name.includes('购入')) return WATCHLIST_TEMPLATES
  if (name.includes('首趋') || name.includes('ETF') || name.includes('E指')) return ETFIRST_TEMPLATES
  return GENERIC_TEMPLATES
}

/** 默认模板（有 default 标记的第一条，否则第一条） */
export function getDefaultAiModeTestTemplate(
  modeName: string | null | undefined,
): AiModeTestTemplate | null {
  const list = getAiModeTestTemplates(modeName)
  if (!list.length) return null
  return list.find((t) => t.default) || list[0]
}
