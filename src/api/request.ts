import axios from 'axios'
import type { AxiosInstance, AxiosRequestConfig, AxiosResponse } from 'axios'
import { ElMessage } from 'element-plus'
import type { ApiResponse } from '@/types'

const http: AxiosInstance = axios.create({
  baseURL: '/api/v1',
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
})

/* 请求拦截器：自动携带 JWT Token */
http.interceptors.request.use((config) => {
  const token = localStorage.getItem('token') || sessionStorage.getItem('token')
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

/* 响应拦截器：统一错误处理 */
http.interceptors.response.use(
  (response: AxiosResponse) => response,
  (error) => {
    if (error.response) {
      const { status, data } = error.response
      if (status === 401) {
        localStorage.removeItem('token')
        sessionStorage.removeItem('token')
        window.location.href = '/login'
        return Promise.reject(error)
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
