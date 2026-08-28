/**
 * 个人复盘页 provide/inject 上下文
 * 拆分计划步骤 5：PersonalReview.vue 在 setup 中调用 usePersonalReview() 拿到 core 返回对象，
 * 通过 providePersonalReview 注入；子组件用 usePersonalReviewContext() 取用同一份状态，
 * 避免向十余个子卡片逐个透传几十个 props。
 */
import { inject, provide } from 'vue'

/** 注入 key（模块级常量，避免字符串拼写不一致） */
const PERSONAL_REVIEW_CONTEXT_KEY = Symbol('PersonalReviewContext')

/**
 * 在 PersonalReview.vue 的 setup 中调用，注入 core composable 返回对象
 * @param {object} ctx usePersonalReview() 的返回值
 */
export function providePersonalReview(ctx) {
  provide(PERSONAL_REVIEW_CONTEXT_KEY, ctx)
}

/**
 * 在子组件 setup 中调用，取用个人复盘上下文
 * @returns {object} core composable 返回对象
 */
export function usePersonalReviewContext() {
  const ctx = inject(PERSONAL_REVIEW_CONTEXT_KEY, null)
  if (!ctx) {
    // 开发环境给出明确提示：子组件必须在 PersonalReview.vue 子树内使用
    throw new Error('[usePersonalReviewContext] 未找到上下文，请确认组件在 PersonalReview.vue 内渲染并已 providePersonalReview')
  }
  return ctx
}
