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
    // 预览服务器代理（npm run preview 时生效）
    preview: {
      port: 4173,
      proxy: {
        '/api': {
          target: env.VITE_API_TARGET || 'http://localhost:3000',
          changeOrigin: true,
        },
      },
    },
    // 开发服务器代理（npm run dev 时生效）
    server: {
      port: 3001,
      proxy: {
        '/api': {
          target: env.VITE_API_TARGET || 'http://localhost:3000',
          changeOrigin: true,
        },
      },
    },
  }
})
