import axios from 'axios'
import type { AxiosInstance, AxiosRequestConfig, AxiosResponse } from 'axios'
import { ElMessage } from 'element-plus'
import type { ApiResponse } from '@/types'

const http: AxiosInstance = axios.create({
  baseURL: '/api/v1',
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
})

/**
 * 解析登录态 token：优先使用 Pinia authStore.token（与 UI 保持一致，避免账号切换时 storage 残留）；
 * 若 authStore 未就绪（如路由守卫早于 app mount 执行）或为空，则 fallback 到 storage 读取。
 * 同时返回前端 store 中已登录的 userId，用于后端可选的「X-Frontend-User-Id」串号诊断头。
 */
function resolveAuth(): { token: string | null; frontUserId: number | null } {
  let token: string | null = null
  let frontUserId: number | null = null
  try {
    // 动态 import，避免在 Pinia 初始化前调用而抛错（顶层直接 useAuthStore 会失败）
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { useAuthStore } = require('@/stores/auth') as typeof import('@/stores/auth')
    const authStore = useAuthStore()
    token = authStore.token || null
    frontUserId = authStore.user?.id ?? null
  } catch (e) {
    // Pinia 尚未就绪：fallback 到 storage 原逻辑
    if (import.meta.env.DEV) {
      // eslint-disable-next-line no-console
      console.warn('[request] authStore 未就绪，使用 storage fallback token')
    }
  }
  // 若 store 中无 token，则仍读 storage（兼容 app 初始化早期的请求，如 guard 预取、登录页请求）
  if (!token) {
    token = localStorage.getItem('token') || sessionStorage.getItem('token')
  }
  // frontUserId 若 store 中取不到，则尽量从 storage.user 中推断（仅用于诊断头，不作为鉴权）
  if (!frontUserId) {
    const userStr = localStorage.getItem('user') || sessionStorage.getItem('user')
    if (userStr) {
      try {
        const parsed = JSON.parse(userStr) as { id?: number }
        frontUserId = parsed.id ?? null
      } catch {
        /* ignore */
      }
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
  return config
})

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
    return response
  },
  (error) => {
    if (error.response) {
      const { status, data } = error.response
      if (status === 401) {
        // 401 时清双端 storage + 跳登录，彻底避免旧 token 循环
        localStorage.removeItem('token')
        localStorage.removeItem('user')
        sessionStorage.removeItem('token')
        sessionStorage.removeItem('user')
        try {
          const { useAuthStore } = require('@/stores/auth') as typeof import('@/stores/auth')
          const authStore = useAuthStore()
          authStore.token = null
          authStore.user = null
        } catch { /* ignore */ }
        window.location.href = '/login'
        return Promise.reject(error)
      }
      // 同日快照冲突（业务错误码 4092）开发态打 DEBUG
      if (import.meta.env.DEV && data && typeof data.code === 'number' && data.code === 4092) {
        // eslint-disable-next-line no-console
        console.debug('[Auth] 检测到同日快照冲突业务码（error），若当前登录账号与提示数据不符，请检查 token 是否串号。', data.message)
      }
      ElMessage.error(data?.message || '请求失败')
    } else {
      ElMessage.error('网络异常，请检查连接')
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
