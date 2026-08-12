/// <reference types="vite/client" />

declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<{}, {}, any>
  export default component
}

import 'vue-router'

declare module 'vue-router' {
  interface RouteMeta {
    /** 页面标题 */
    title?: string
    /** 公开路由（无需登录） */
    public?: boolean
    /** 允许访问的角色 */
    roles?: string[]
    /** 不进入 keep-alive（详情页等按查询参数区分实例） */
    noCache?: boolean
  }
}
