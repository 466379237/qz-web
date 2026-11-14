/**
 * 复盘笔记结构化解析纯函数
 * 从 usePersonalReview.js 抽离（拆分计划步骤 1）：
 * 笔记以文字标签（【预计明日】/【股票方案】/【综合评分】）存结构化字段，
 * 这里集中提供解析/剥离/模板工具，供保存与展示链路复用。
 */
import { SCORE_TAG } from '@/utils/stockScore'

/** 复盘笔记格式模板：用于在笔记为空时自动填入，引导用户按结构化方式记录复盘思考 */
export const REVIEW_NOTE_TEMPLATE = `【今天复盘】

【明天计划】`

/** 预计明日涨跌标签（以文字形式写入复盘笔记，供次日解析展示） */
export const EXPECT_TAG = '【预计明日】'
/** 预计明日涨跌选项（与下拉框、解析值一致） */
export const EXPECT_OPTIONS = ['上涨', '下跌', '横盘']

/** 股票方案标签（以文字形式写入复盘笔记，供次日解析展示） */
export const STOCK_PLAN_TAG = '【股票方案】'
/** 盈利模式股票方案字典 key */
export const STOCK_PLAN_PROFIT_DICT = 'stock_plan_profit'
/** 亏本模式股票方案字典 key */
export const STOCK_PLAN_LOSS_DICT = 'stock_plan_loss'

/** 从复盘笔记中提取【明天计划】段落，作为「添加计划」弹窗的默认计划内容 */
export function extractTomorrowPlanContent(note) {
  if (!note) return ''
  // 取首个【明天计划】后直到下一个【 标题（如【预计明日】【股票方案】等）或文本结尾之间的内容
  const match = note.match(/【明天计划】\s*([\s\S]*?)(?=\s*【|$)/)
  return match ? match[1].trim() : ''
}

/** 从笔记文本中解析【预计明日】预测值（无则返回 ''） */
export function parsePrediction(note = '') {
  const m = String(note).match(new RegExp(`${EXPECT_TAG}([^\n【】]+)`))
  return m ? m[1].trim() : ''
}

/** 去除笔记中的【预计明日】行（含行尾换行），返回剩余内容 */
export function stripPredictionLine(note = '') {
  return String(note).replace(new RegExp(`${EXPECT_TAG}[^\n]*\n?`), '').trim()
}

/** 从笔记文本中解析【股票方案】值（无则返回 ''；遇「名称（说明）」括号截断，仅取方案名与字典 value 匹配） */
export function parseStockPlan(note = '') {
  const m = String(note).match(new RegExp(`${STOCK_PLAN_TAG}([^\n【】]+)`))
  if (!m) return ''
  // 兼容「名称（说明）」：括号前为方案名（与字典 value 一致），说明不参与回显/回填
  return m[1].trim().split(/[（(]/)[0].trim()
}

/** 从笔记文本中解析【综合评分】分数的数值（无则返回 null）
 *  历史回看要用「当天记录下来的评分」重算扇形，不能拿当前表单的实时评分 */
export function parseScore(note = '') {
  const m = String(note).match(new RegExp(`${SCORE_TAG}\\s*(\\d+(?:\\.\\d+)?)\\s*分`))
  return m ? Number(m[1]) : null
}

/** 去除笔记中的【股票方案】行（含行尾换行），返回剩余内容 */
export function stripStockPlanLine(note = '') {
  return String(note).replace(new RegExp(`${STOCK_PLAN_TAG}[^\n]*\n?`), '').trim()
}

/** 去除笔记中的【综合评分】行（含行尾换行），返回剩余内容 */
export function stripScoreLine(note = '') {
  return String(note).replace(new RegExp(`${SCORE_TAG}[^\n]*\n?`), '').trim()
}

/** 去除笔记中的结构化标签行（综合评分 + 预计明日 + 股票方案），返回纯笔记内容 */
export function stripStructuredLines(note = '') {
  return stripScoreLine(stripStockPlanLine(stripPredictionLine(note)))
}

/**
 * 判断笔记是否只有模板骨架（标题行 + 自动注入的今日涨跌 + 结构化行），即没有任何用户正文：
 * 剥离结构化行后，去掉【今天复盘】紧随注入的「今日：xxx」行、两个标题行与所有空白，剩余为空即判定。
 * 解决 buildBaseTemplate 依赖今日涨跌加载状态的窗口期漏洞：
 * 无论 officialQuote（todayChangeText）是否就绪，判定结果一致，避免「模板+今日涨跌」被误判为有内容而放行保存
 */
export function isTemplateOnlyNote(note = '') {
  const body = stripStructuredLines(String(note || ''))
    .replace(/【今天复盘】今日：[^\n]*\n?/, '【今天复盘】')  // 仅剥紧随标题的注入行，正文中的「今日：」不受影响
    .replace(/【今天复盘】/, '')
    .replace(/【明天计划】/, '')
    .replace(/\s+/g, '')
  return body === ''
}

/**
 * 构建含今日涨跌注入的基础模板（用于空笔记填充 + 空提交校验）
 * @param {string} todayChangeText 今日涨跌文案（来自权威日K，空则不注入）
 */
export function buildBaseTemplate(todayChangeText = '') {
  return todayChangeText
    ? REVIEW_NOTE_TEMPLATE.replace('【今天复盘】', `【今天复盘】今日：${todayChangeText}`)
    : REVIEW_NOTE_TEMPLATE
}
