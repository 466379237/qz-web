import { createApp } from 'vue'
import { createPinia } from 'pinia'
/**
 * Element Plus 按需引入
 *
 * 组件本身由 vite 里的 unplugin-vue-components + ElementPlusResolver 自动按需注册（自带样式）；
 * 但「函数式调用」的服务不走模板解析，resolver 不会帮它们带样式，必须在这里手动引一次：
 *   ElMessage / ElMessageBox / v-loading
 * 不引会出现「提示框没背景、没圆角、没阴影」的裸样式。
 *
 * 注意：不再 `app.use(ElementPlus)` + `element-plus/dist/index.css`。
 * 原来的写法会把整个组件库和 361KB 全量 CSS 塞进首屏，等于按需引入白配；
 * 中文本地化改由 App.vue 里的 <el-config-provider> 提供。
 */
import 'element-plus/theme-chalk/base.css'
import 'element-plus/theme-chalk/el-message.css'
import 'element-plus/theme-chalk/el-message-box.css'
import 'element-plus/theme-chalk/el-loading.css'
import App from './App.vue'
import router from './router'
import { useAuthStore } from './stores/auth'
import { useThemeStore } from './stores/theme'
import { initTrack, markPageEnter, markPageLeave, track } from './utils/track'
import { vTrack, vTrackExpose } from './directives/track'
import './assets/styles/main.css'

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
app.use(router)

/* 主题色：挂载前先按本地缓存上色，避免首屏/登录页出现默认色闪烁 */
useThemeStore(pinia).applyCached()

/* 埋点：全局错误捕获 + 指令注册 */
app.directive('track', vTrack)
app.directive('track-expose', vTrackExpose)
initTrack(app)

/*
 * 自动 PV + 停留时长
 * 注意顺序：先结算上一页再记新页，否则最后一页的停留会算到新页面头上。
 * 页面被 keep-alive 缓存也走这里，因为埋点只关心「用户看见哪个路由」。
 */
router.afterEach((to, _from, failure) => {
  if (failure) return
  markPageLeave()
  markPageEnter(to.path, to.meta?.title as string | undefined)

  // 复盘向导步骤：路径直接能推出来，不用在 4 个页面里各写一遍
  const step = to.path.match(/^\/reviews\/personal\/([^/]+)/)?.[1]
  if (step) {
    track('review_step_enter', { step })
  }
})

/* 初始化认证状态 */
const authStore = useAuthStore()
authStore.initAuth()

app.mount('#app')
