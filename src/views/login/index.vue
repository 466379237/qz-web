<!--
 * 个人复盘 - 登录页面
 * 简约风格设计 - 深色主题
 * 默认账号：admin / admin123
-->
<template>
  <div class="login-container">
    <!-- 背景装饰 -->
    <div class="bg-decoration">
      <div class="grid-pattern"></div>
      <div class="gradient-overlay"></div>
    </div>

    <!-- 登录卡片 -->
    <div class="login-card">
      <!-- Logo 区域 -->
      <div class="login-header">
        <div class="logo-wrapper">
          <svg class="logo-icon" viewBox="0 0 24 24" width="48" height="48">
            <defs>
              <linearGradient id="logoGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" style="stop-color:var(--info);stop-opacity:1" />
                <stop offset="100%" style="stop-color:#1ebf6f;stop-opacity:1" />
              </linearGradient>
            </defs>
            <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" stroke="url(#logoGradient)" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </div>
        <h1 class="title">个人复盘</h1>
        <p class="subtitle">智能分析 · 自动记录</p>
      </div>

      <!-- 表单区域 -->
      <el-form ref="formRef" :model="form" :rules="rules" class="login-form" @submit.prevent="handleLogin">
        <el-form-item prop="username">
          <el-input
            v-model="form.username"
            placeholder="请输入用户名"
            prefix-icon="User"
            size="large"
            clearable
          />
        </el-form-item>

        <el-form-item prop="password">
          <el-input
            v-model="form.password"
            type="password"
            placeholder="请输入密码"
            prefix-icon="Lock"
            size="large"
            show-password
            @keyup.enter="handleLogin"
          />
        </el-form-item>

        <el-form-item class="remember-item">
          <el-checkbox v-model="remember" label="记住我" />
        </el-form-item>

        <el-form-item>
          <el-button
            type="primary"
            :loading="loading"
            class="login-button"
            @click="handleLogin"
          >
            {{ loading ? '登录中...' : '登 录' }}
          </el-button>
        </el-form-item>

        <!-- 错误提示 -->
        <transition name="fade">
          <div v-if="errorMsg" class="error-message">
            <el-icon><WarningFilled /></el-icon>
            <span>{{ errorMsg }}</span>
          </div>
        </transition>
      </el-form>

      <!-- 底部提示 -->
      <div class="login-footer">
        <span class="default-account">默认账号：admin / admin123</span>
      </div>
    </div>

    <!-- 版权信息 -->
    <div class="copyright">
      © 2024 个人复盘 · 专业智能投资分析平台
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { WarningFilled } from '@element-plus/icons-vue'
import { consumeForceLogoutReason } from '@/utils/forceLogout'
import type { FormInstance, FormRules } from 'element-plus'

const router = useRouter()
const authStore = useAuthStore()
const formRef = ref<FormInstance>()
const loading = ref(false)
const errorMsg = ref('')
const remember = ref(false)
/** 强制退出原因的展示定时器（卸载时清理，避免页面切走后仍改状态） */
let reasonTimer: ReturnType<typeof setTimeout> | null = null

/**
 * 11:30 自动退出后跳回登录页：消费一次性原因并展示，
 * 后端不传原因（前端清 token 即可），所以提示完全由本地标记驱动。
 */
onMounted(() => {
  const reason = consumeForceLogoutReason()
  if (!reason) return
  errorMsg.value = reason
  reasonTimer = setTimeout(() => {
    errorMsg.value = ''
    reasonTimer = null
  }, 8000)
})

onUnmounted(() => {
  if (reasonTimer) {
    clearTimeout(reasonTimer)
    reasonTimer = null
  }
})

// 表单数据
const form = reactive({
  username: '',
  password: '',
})

// 表单验证规则
const rules: FormRules = {
  username: [
    { required: true, message: '请输入用户名', trigger: 'blur' },
    { min: 3, message: '用户名至少 3 个字符', trigger: 'blur' },
  ],
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' },
    { min: 6, message: '密码不少于 6 位', trigger: 'blur' },
  ],
}

/**
 * 处理登录逻辑
 */
async function handleLogin() {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return

  loading.value = true
  errorMsg.value = ''

  try {
    await authStore.login(
      { username: form.username, password: form.password },
      remember.value
    )
    router.push('/home')
  } catch (err: any) {
    // 业务失败（HTTP 200 + code≠0）由 authStore 抛出，文案在 err.message；HTTP 异常则取响应体 message
    errorMsg.value = err.response?.data?.message || err.message || '登录失败，请重试'
    // 3秒后自动清除错误信息
    setTimeout(() => {
      errorMsg.value = ''
    }, 3000)
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
/* ========== 容器布局 ========== */
.login-container {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  overflow: hidden;
  background: linear-gradient(135deg, #0f1419 0%, #1a2332 50%, #0f1419 100%);
}

/* ========== 背景装饰 ========== */
.bg-decoration {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.grid-pattern {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background-image:
    linear-gradient(rgba(56, 123, 255, 0.03) 1px, transparent 1px),
    linear-gradient(90deg, rgba(56, 123, 255, 0.03) 1px, transparent 1px);
  background-size: 50px 50px;
  animation: gridMove 20s linear infinite;
}

@keyframes gridMove {
  0% { transform: translate(0, 0); }
  100% { transform: translate(50px, 50px); }
}

.gradient-overlay {
  position: absolute;
  top: -50%;
  left: -50%;
  width: 200%;
  height: 200%;
  background: radial-gradient(
    circle at 30% 30%,
    rgba(56, 123, 255, 0.08) 0%,
    transparent 50%
  );
  animation: gradientRotate 30s linear infinite;
}

@keyframes gradientRotate {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}

/* ========== 登录卡片 ========== */
.login-card {
  position: relative;
  width: 420px;
  padding: 48px 40px;
  background: rgba(26, 35, 50, 0.95);
  border: 1px solid rgba(56, 123, 255, 0.1);
  border-radius: 16px;
  backdrop-filter: blur(20px);
  box-shadow:
    0 8px 32px rgba(0, 0, 0, 0.4),
    0 0 0 1px rgba(56, 123, 255, 0.05),
    inset 0 1px 0 rgba(255, 255, 255, 0.05);
  animation: cardFadeIn 0.6s ease-out;
}

@keyframes cardFadeIn {
  from {
    opacity: 0;
    transform: translateY(20px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

/* ========== Logo 区域 ========== */
.login-header {
  text-align: center;
  margin-bottom: 40px;
}

.logo-wrapper {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 80px;
  height: 80px;
  margin-bottom: 20px;
  background: linear-gradient(135deg, rgba(56, 123, 255, 0.1) 0%, rgba(30, 191, 111, 0.1) 100%);
  border-radius: 20px;
  animation: logoFloat 3s ease-in-out infinite;
}

@keyframes logoFloat {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-8px); }
}

.logo-icon {
  filter: drop-shadow(0 4px 12px rgba(56, 123, 255, 0.3));
}

.title {
  margin: 0 0 8px 0;
  font-size: 28px;
  font-weight: 600;
  color: #ffffff;
  letter-spacing: 1px;
  text-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
}

.subtitle {
  margin: 0;
  font-size: 14px;
  color: rgba(255, 255, 255, 0.5);
  letter-spacing: 2px;
}

/* ========== 表单样式 ========== */
.login-form {
  margin-top: 0;
}

.login-form :deep(.el-form-item) {
  margin-bottom: 24px;
}

.login-form :deep(.el-input__wrapper) {
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 10px;
  box-shadow: none;
  transition: all 0.3s ease;
}

.login-form :deep(.el-input__wrapper:hover) {
  border-color: rgba(56, 123, 255, 0.3);
  background: rgba(255, 255, 255, 0.08);
}

.login-form :deep(.el-input__wrapper.is-focus) {
  border-color: var(--info);
  background: rgba(255, 255, 255, 0.1);
  box-shadow: 0 0 0 3px rgba(56, 123, 255, 0.1);
}

.login-form :deep(.el-input__inner) {
  color: #ffffff;
  font-size: 15px;
}

.login-form :deep(.el-input__inner::placeholder) {
  color: rgba(255, 255, 255, 0.3);
}

.login-form :deep(.el-input__prefix) {
  color: rgba(255, 255, 255, 0.5);
}

.login-form :deep(.el-input__suffix) {
  color: rgba(255, 255, 255, 0.5);
}

/* 记住我 */
.remember-item {
  margin-bottom: 20px;
}

.remember-item :deep(.el-checkbox__label) {
  color: rgba(255, 255, 255, 0.6);
  font-size: 14px;
}

.remember-item :deep(.el-checkbox__inner) {
  background: rgba(255, 255, 255, 0.05);
  border-color: rgba(255, 255, 255, 0.2);
}

.remember-item :deep(.el-checkbox__input.is-checked .el-checkbox__inner) {
  background: var(--info);
  border-color: var(--info);
}

/* 登录按钮 */
.login-button {
  width: 100%;
  height: 48px;
  font-size: 16px;
  font-weight: 600;
  letter-spacing: 2px;
  border: none;
  border-radius: 10px;
  background: linear-gradient(135deg, var(--info) 0%, #1ebf6f 100%);
  box-shadow: 0 4px 16px rgba(56, 123, 255, 0.3);
  transition: all 0.3s ease;
}

.login-button:hover {
  transform: translateY(-2px);
  box-shadow: 0 6px 24px rgba(56, 123, 255, 0.4);
}

.login-button:active {
  transform: translateY(0);
}

/* 错误提示 */
.error-message {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 12px;
  margin-top: 8px;
  color: #f65159;
  font-size: 14px;
  background: rgba(246, 81, 89, 0.1);
  border: 1px solid rgba(246, 81, 89, 0.2);
  border-radius: 8px;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.3s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

/* ========== 底部提示 ========== */
.login-footer {
  margin-top: 24px;
  text-align: center;
}

.default-account {
  font-size: 13px;
  color: rgba(255, 255, 255, 0.4);
  letter-spacing: 0.5px;
}

/* ========== 版权信息 ========== */
.copyright {
  position: absolute;
  bottom: 24px;
  left: 0;
  right: 0;
  text-align: center;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.3);
  letter-spacing: 1px;
}

/* ========== 响应式适配 ========== */
@media (max-width: 480px) {
  .login-card {
    width: 90%;
    padding: 32px 24px;
  }

  .title {
    font-size: 24px;
  }

  .logo-wrapper {
    width: 64px;
    height: 64px;
  }

  .logo-icon {
    width: 36px;
    height: 36px;
  }
}
</style>
