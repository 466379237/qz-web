<!--
 * 登录模块
 * 默认账号：admin / admin123
 * 后端返回 { token, user } 单 token 模式
-->
<template>
  <div class="login-container">
    <el-card class="login-card" shadow="always">
      <div class="login-header">
        <svg viewBox="0 0 24 24" width="32" height="32" style="stroke: var(--info); fill: none; stroke-width: 2;">
          <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
        </svg>
        <h2 style="margin-top: 8px; font-weight: 500;">股票短信管理系统</h2>
        <p style="font-size: 13px; color: var(--text-secondary); margin-top: 4px;">智能分析 · 自动记录</p>
      </div>

      <el-form ref="formRef" :model="form" :rules="rules" size="large" @submit.prevent="handleLogin">
        <el-form-item prop="username">
          <el-input v-model="form.username" placeholder="用户名" prefix-icon="User" />
        </el-form-item>
        <el-form-item prop="password">
          <el-input v-model="form.password" type="password" placeholder="密码" prefix-icon="Lock" show-password @keyup.enter="handleLogin" />
        </el-form-item>
        <el-form-item>
          <el-checkbox v-model="remember">记住我</el-checkbox>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" style="width: 100%;" @click="handleLogin">登 录</el-button>
        </el-form-item>
        <div v-if="errorMsg" style="color: var(--danger); font-size: 12px; text-align: center;">{{ errorMsg }}</div>
      </el-form>

      <div style="margin-top: 16px; font-size: 12px; color: var(--text-tertiary); text-align: center;">
        默认账号：admin / admin123
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import type { FormInstance, FormRules } from 'element-plus'

const router = useRouter()
const authStore = useAuthStore()
const formRef = ref<FormInstance>()
const loading = ref(false)
const errorMsg = ref('')
const remember = ref(false)

const form = reactive({
  username: '',
  password: '',
})

const rules: FormRules = {
  username: [{ required: true, message: '请输入用户名', trigger: 'blur' }],
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' },
    { min: 6, message: '密码不少于 6 位', trigger: 'blur' },
  ],
}

async function handleLogin() {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return
  loading.value = true
  errorMsg.value = ''
  try {
    await authStore.login({ username: form.username, password: form.password }, remember.value)
    router.push('/dashboard')
  } catch (err: any) {
    errorMsg.value = err.response?.data?.message || '登录失败，请重试'
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.login-container {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  background: linear-gradient(135deg, var(--sidebar) 0%, var(--sidebar-hover) 100%);
}
.login-card {
  width: 400px;
  padding: 16px;
}
.login-header {
  text-align: center;
  margin-bottom: 24px;
}
</style>
