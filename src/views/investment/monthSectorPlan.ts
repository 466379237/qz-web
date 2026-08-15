/**
 * 月度板块策略数据
 * 按 A 股日历季节性规律固化（主力板块 + 板块分析 + 传统板块提醒）
 * sectors / analysis 由业务侧提供，reminders 按传统季节性事件补充
 */

export interface MonthSectorPlan {
  /** 月份 1-12 */
  month: number
  /** 本月主力板块 */
  sectors: string[]
  /** 板块分析 */
  analysis: string
  /** 传统板块提醒（季节性事件） */
  reminders: string[]
}

export const monthSectorPlans: MonthSectorPlan[] = [
  {
    month: 1,
    sectors: ['农业', '消费', '银行'],
    analysis: '中央一号文件预期+银行冲年报',
    reminders: ['中央一号文件发布（农业）', '年报业绩预告窗口', '春节消费旺季临近'],
  },
  {
    month: 2,
    sectors: ['农业', '影视', '白酒'],
    analysis: '一号文件落地+春节档+过年喝酒',
    reminders: ['中央一号文件落地（农业）', '春节档电影票房', '白酒春节动销'],
  },
  {
    month: 3,
    sectors: ['环保', '新能源', '国企改革'],
    analysis: '两会开，政策预期最满',
    reminders: ['全国两会召开（政策主题）', '新能源补贴政策预期', '国企改革政策'],
  },
  {
    month: 4,
    sectors: ['一季报好公司', '白酒医药'],
    analysis: '一季报密集发，业绩牛的被追捧',
    reminders: ['一季报密集披露（月底截止）', '年报收官', '白酒医药防御属性'],
  },
  {
    month: 5,
    sectors: ['电力', '军工', '消费'],
    analysis: '夏季用电高峰+军工事件预期',
    reminders: ['夏季用电高峰（电力）', '军工事件催化', '五一小长假消费'],
  },
  {
    month: 6,
    sectors: ['科技', '中报预增股'],
    analysis: '半年报预告，资金找高增长',
    reminders: ['中报预告披露窗口', '618 电商大促', '科技产业催化'],
  },
  {
    month: 7,
    sectors: ['中报', '电力', '旅游'],
    analysis: '中报正式发+暑运+用电高峰',
    reminders: ['中报正式披露', '暑期出行高峰（旅游）', '三伏天用电高峰'],
  },
  {
    month: 8,
    sectors: ['消费电子', '旅游酒店'],
    analysis: '暑期消费旺季',
    reminders: ['暑期旅游消费高峰', '消费电子新品发布季', '开学季备货'],
  },
  {
    month: 9,
    sectors: ['军工', '消费'],
    analysis: '国庆阅兵预期+中秋国庆备货',
    reminders: ['国庆阅兵预期（军工）', '中秋国庆双节备货（消费）', '季末资金博弈'],
  },
  {
    month: 10,
    sectors: ['三季报', '双十一消费'],
    analysis: '三季报发+双十一预热',
    reminders: ['三季报披露（月底截止）', '双十一预热（电商物流）', '政策会议预期'],
  },
  {
    month: 11,
    sectors: ['燃气供暖', '物流自贸'],
    analysis: '入冬供暖+转下一年预期',
    reminders: ['入冬供暖（燃气煤炭）', '双十一物流高峰', '自贸区政策预期'],
  },
  {
    month: 12,
    sectors: ['会议概念', '农业', '白酒'],
    analysis: '年底会议定调+跨年行情',
    reminders: ['中央经济工作会议定调', '跨年行情（白酒消费）', '春耕备耕预期（农业）'],
  },
]

/** 按月份取板块策略，无匹配返回 null */
export function getMonthSectorPlan(month: number): MonthSectorPlan | null {
  return monthSectorPlans.find((item) => item.month === month) ?? null
}
