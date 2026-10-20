<!--
 * 应用根组件
 * 用 <el-config-provider> 提供中文语言包（替代原先 app.use(ElementPlus, { locale })）：
 * 后者会顺带全量注册组件 + 全量引入 CSS，是首屏体积的主要来源。
-->
<template>
  <ElConfigProvider :locale="zhCn">
    <router-view />
  </ElConfigProvider>
</template>

<script setup lang="ts">
import { ElConfigProvider } from 'element-plus'
// @ts-expect-error element-plus 中文语言包无类型声明
import zhCn from 'element-plus/dist/locale/zh-cn.mjs'
</script>
