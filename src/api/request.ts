import axios from 'axios'
import type { AxiosInstance, AxiosRequestConfig, AxiosResponse } from 'axios'
import { ElMessage } from 'element-plus'
import type { ApiResponse } from '@/types'
import { toFriendlyMessage } from '@/utils/errorMessage'
import { track } from '@/utils/track'

const http: AxiosInstance = axios.create({
  baseURL: '/api/v1',
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
})

/**
 * 解析登录态 token。
 *
 * 为什么直接读 storage（而不是先读 Pinia store）：
 * 登录态的唯一写入方就是 authStore —— login / logout / 401 兜底清理都会同步本地 storage，
 * 所以 storage 本身就是最可靠的事实来源。原实现想「优先读 store」，用的是
 * `require('@/stores/auth')`，但 Vite 产物是浏览器 ESM，根本没有 require：
 * 每次请求都会抛一次 ReferenceError 被 catch 吞掉，等于这段逻辑从未执行过，
 * 还白白付出一次异常构造的开销。这里如实改成读 storage，并去掉无效的 try/catch。
 *
 * 同时返回前端记录的 userId，用于后端可选的「X-Frontend-User-Id」串号诊断头。
 */
function resolveAuth(): { token: string | null; frontUserId: number | null } {
  const token = localStorage.getItem('token') || sessionStorage.getItem('token')

  let frontUserId: number | null = null
  // 仅用于诊断头，不参与鉴权
  const userStr = localStorage.getItem('user') || sessionStorage.getItem('user')
  if (userStr) {
    try {
      const parsed = JSON.parse(userStr) as { id?: number }
      frontUserId = parsed.id ?? null
    } catch {
      /* ignore */
    }
  }
  return { token, frontUserId }
}

/* 请求拦截器：自动携带 JWT Token，可选注入前端期望 userId 作串号诊断 */
http.interceptors.request.use((config) => {
  const { token, frontUserId } = resolveAuth()
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`
  }
  // 前端期望的 userId：后端仅在与 JWT 不一致时打 WARNING 日志，绝不用于鉴权
  if (frontUserId != null && config.headers) {
    config.headers['X-Frontend-User-Id'] = String(frontUserId)
  }
  if (import.meta.env.DEV) {
    // eslint-disable-next-line no-console
    console.debug('[Auth] request', config.method?.toUpperCase(), config.url, { tokenAttached: !!token, frontUserId })
  }
  // 埋点：记录请求开始时间，用于统计慢接口（不改变任何业务行为）
  ;(config as any).__t0 = performance.now()
  return config
})

/** 是否是需要跳过的请求（埋点上报自身，避免自我递归） */
function isTrackRequest(url?: string): boolean {
  return !!url && url.includes('/track/')
}

/** 上报接口耗时（> 2000ms 记慢接口，失败记 api_error） */
function reportApi(
  url: string | undefined,
  method: string | undefined,
  status: number,
  startedAt: number | undefined,
  code?: number,
) {
  if (isTrackRequest(url)) return
  const cost = performance.now() - (startedAt ?? performance.now())
  if (status >= 200 && status < 300) {
    if (cost > 2000) {
      track('api_slow', { path: url, method, status }, { durationMs: Math.round(cost) })
    }
    return
  }
  track('api_error', { path: url, method, status, code: code ?? null }, { durationMs: Math.round(cost) })
}

/* 响应拦截器：统一错误处理 */
http.interceptors.response.use(
  (response: AxiosResponse) => {
    // 同日快照冲突（code 4092）时在开发环境输出 DEBUG 信息，便于排查 token 串号
    if (import.meta.env.DEV) {
      const data: any = response.data
      if (data && typeof data.code === 'number' && data.code === 4092) {
        // eslint-disable-next-line no-console
        console.debug('[Auth] 检测到同日快照冲突业务码，若当前登录账号与返回数据不符，请检查 token 是否串号。', data.message)
      }
    }
    const cfg = response.config as any
    reportApi(
      cfg?.url,
      cfg?.method?.toUpperCase(),
      response.status,
      cfg?.__t0,
      (response.data as any)?.code,
    )
    return response
  },
  (error) => {
    const errCfg = (error.config ?? {}) as any
    if (error.response) {
      const { status, data } = error.response
      // 埋点：接口错误（401 是登录态失效，仍记录，便于看会话中断频率）
      reportApi(errCfg.url, errCfg.method?.toUpperCase(), status, errCfg.__t0, data?.code)
      if (status === 401) {
        // 401 时清双端 storage + 跳登录，彻底避免旧 token 循环
        // 说明：这里不再去改 Pinia（原实现用 require，浏览器里根本执行不到）；
        // 整页跳转 /login 后应用会重装、store 自然重建成空态，无需手工清理。
        localStorage.removeItem('token')
        localStorage.removeItem('user')
        sessionStorage.removeItem('token')
        sessionStorage.removeItem('user')
        window.location.href = '/login'
        return Promise.reject(error)
      }
      // 同日快照冲突（业务错误码 4092）开发态打 DEBUG
      if (import.meta.env.DEV && data && typeof data.code === 'number' && data.code === 4092) {
        // eslint-disable-next-line no-console
        console.debug('[Auth] 检测到同日快照冲突业务码（error），若当前登录账号与提示数据不符，请检查 token 是否串号。', data.message)
      }
      // 技术细节留给控制台，用户只看人话
      console.error('[request]', error.config?.method?.toUpperCase(), error.config?.url, data)
      ElMessage.error(toFriendlyMessage(error, '请求失败'))
    } else {
      console.error('[request] 网络异常', error)
      // status 0 = 网络层失败（断网 / 超时），区别于 HTTP 错误
      reportApi(errCfg.url, errCfg.method?.toUpperCase(), 0, errCfg.__t0)
      ElMessage.error(toFriendlyMessage(error, '网络异常，请检查连接'))
    }
    return Promise.reject(error)
  },
)

/* 泛型封装 */
export function get<T>(url: string, params?: Record<string, any>, config?: AxiosRequestConfig): Promise<ApiResponse<T>> {
  return http.get(url, { params, ...config }).then(res => res.data)
}

export function post<T>(url: string, data?: any, config?: AxiosRequestConfig): Promise<ApiResponse<T>> {
  return http.post(url, data, config).then(res => res.data)
}

export function put<T>(url: string, data?: any, config?: AxiosRequestConfig): Promise<ApiResponse<T>> {
  return http.put(url, data, config).then(res => res.data)
}

export function del<T>(url: string, config?: AxiosRequestConfig): Promise<ApiResponse<T>> {
  return http.delete(url, config).then(res => res.data)
}

export function patch<T>(url: string, data?: any, config?: AxiosRequestConfig): Promise<ApiResponse<T>> {
  return http.patch(url, data, config).then(res => res.data)
}

/** 上传 FormData（不强制 JSON Content-Type，由浏览器带 multipart boundary） */
export function postForm<T>(url: string, data: FormData, config?: AxiosRequestConfig): Promise<ApiResponse<T>> {
  return http.post(url, data, {
    ...config,
    headers: {
      ...config?.headers,
      'Content-Type': 'multipart/form-data',
    },
  }).then(res => res.data)
}
