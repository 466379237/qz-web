import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import AutoImport from 'unplugin-auto-import/vite'
import Components from 'unplugin-vue-components/vite'
import { ElementPlusResolver } from 'unplugin-vue-components/resolvers'
import { resolve } from 'path'

export default defineConfig(({ mode }) => {
  // 显式加载环境变量（支持 .env.production / .env.development）
  const env = loadEnv(mode, process.cwd(), '')

  return {
    plugins: [
      vue(),
      AutoImport({
        resolvers: [ElementPlusResolver()],
      }),
      Components({
        resolvers: [ElementPlusResolver()],
      }),
    ],
    resolve: {
      alias: {
        '@': resolve(__dirname, 'src'),
      },
    },
    /**
     * marked / dompurify 不参与依赖预构建。
     * 原因：本地沙箱对批量删除有保护，vite 提交新的 deps 缓存时会删除临时目录超过阈值导致进程退出；
     * 这两个包本身是纯 ESM，浏览器可直接加载，生产构建由 rollup 正常打包，不受影响。
     */
    optimizeDeps: {
      exclude: ['marked', 'dompurify'],
    },
    /**
     * 产物分组：原先没有任何 build 配置，Rollup 默认策略把 1.1MB 塞进首屏 index.js，
     * 且 echarts 被打进多个页面的分包（install-*.js 421KB / techIndicators-*.js 482KB 里都有它）。
     * 这里按库拆 vendor：体积大、变动少的库单独缓存，业务代码更新不影响它们的缓存命中。
     */
    build: {
      chunkSizeWarningLimit: 900,
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            const path = id.replace(/\\/g, '/')
            if (!path.includes('node_modules')) return
            // 注意：echarts 不做 manualChunks。
            // 试过按库拆成 vendor-echarts，Vite 会给入口补一条 side-effect import 来保证执行顺序，
            // 结果 1MB 的图表库被塞进首屏 preload（实测 index.html 里出现 modulepreload）。
            // 保持交给 Rollup 默认策略：只有图表页会拉取它。
            if (path.includes('/element-plus/') || path.includes('/@element-plus/')) return 'vendor-element'
            if (path.includes('/marked/') || path.includes('/dompurify/')) return 'vendor-markdown'
            if (path.includes('/dayjs/')) return 'vendor-dayjs'
            // 其余（vue / axios / echarts / sortable…）一律交给 Rollup 默认策略。
            // 不要写 `return 'vendor'` 兜底：那会把 echarts 也并进一个被入口静态引用的块，
            // 1MB 图表库跟着首屏一起下载（实测首屏 JS 反而更大）。
            return
          },
        },
      },
    },
    // 预览服务器代理（npm run preview 时生效）
    preview: {
      port: 6173,
      proxy: {
        '/api': {
          target: env.VITE_API_TARGET || 'http://localhost:6080',
          changeOrigin: true,
          // 转发真实客户端 IP，后端限流才能按 IP 分桶（否则本地全部落到 'local' 共用一个桶）
          xfwd: true,
        },
      },
    },
    // 开发服务器代理（npm run dev 时生效）
    server: {
      port: 6081,
      proxy: {
        '/api': {
          target: env.VITE_API_TARGET || 'http://localhost:6080',
          changeOrigin: true,
          // 转发真实客户端 IP，后端限流才能按 IP 分桶（否则本地全部落到 'local' 共用一个桶）
          xfwd: true,
        },
      },
    },
  }
})
