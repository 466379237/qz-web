# QZ 个人复盘系统 — 管理系统前端

> Vue 3 + TypeScript + Vite + Element Plus + Pinia

本前端是 **上传持仓 + 股池管理 + 周计划 + 复盘** 的 Web 管理端。  
**不是**交易下单 / 成交录入系统；券商侧交易结束后，在本系统粘贴持仓文本并复盘。

---

## 快速开始

```bash
npm install
npm run dev
```

- 开发端口：**3001**（Vite；避免与后端 3000 冲突）
- `/api` 通过 Vite proxy 转发到后端 `http://localhost:3000`，无跨域问题
- 需先启动后端与 MySQL；完整联调见 `.cursor/skills/qz-planner/SKILL.md`

访问：`http://localhost:3001`

## 类型检查门禁（防回归）

存量 53 条类型错误已于 `d32d850` 清零。为防止重新红回去：

```bash
npm run verify   # 一键类型门禁：vue-tsc --noEmit，通过/失败各一行结论
```

- 耗时约 **30–60 秒**（全量 `vue-tsc`，无法只查改动文件；本机实测约 26s）。
- 失败时退出码非 0，可直接作为 CI 的构建前置步骤。
- 本仓库没有 husky / lint-staged，钩子与 CI 都复用仓库内脚本，不新增依赖。

### 可选：提交前拦截

确需本地硬拦截时，用仓库内的原生钩子手动开启（零依赖，只影响当前 clone）：

```bash
git config core.hooksPath scripts/git-hooks   # 启用
git config --unset core.hooksPath             # 关闭
SKIP_TYPECHECK=1 git commit -m "..."          # 单次跳过
```

代价是每次提交多约 30–60 秒；只改文档或样式时可用 `SKIP_TYPECHECK=1` 跳过。

### CI（Gitee Go）

[`.workflow/qz-web-typecheck.yml`](.workflow/qz-web-typecheck.yml) 定义了最小流水线：`npm ci` → `npm run verify` → `npm run build`，类型不通过即中断。

YAML 只描述流程，**不含 runner / 镜像标识**；首次接入需在 Gitee 仓库「服务 → Gitee Go」创建并绑定构建环境。以下项需按实际环境确认：

- 流水线系统是否就是 Gitee Go；若是 Jenkins / 其他系统，直接调用 `npm run verify` 即可，本 YAML 可删。
- `nodeVersion`（当前写 20）是否为该构建环境支持；vite 5 要求 Node 18+。
- 触发分支：当前 push 仅 `master`，PR 为 `master` / `v2`；是否需要覆盖 `feat/*`。
- 国内 runner 拉包慢时，取消 YAML 中 `registry.npmmirror.com` 那行的注释。

> 红线：不得用 `@ts-ignore` / `@ts-expect-error` / `as any` / 放宽 `tsconfig` 来换绿。

## 技术栈

| 技术 | 用途 |
|------|------|
| Vue 3.4+ | Composition API + `<script setup>` |
| Vite 5+ | 构建与 HMR |
| TypeScript | 类型安全 |
| Element Plus | UI 组件 |
| Pinia | 状态管理 |
| Vue Router | 路由 |
| ECharts | 图表 |
| Tailwind CSS | 样式辅助 |

## 文档

- 领域上下文：[`../.cursor/skills/qz-planner/domain-context.md`](../.cursor/skills/qz-planner/domain-context.md)
- 轮次对齐计划：[`../.trae/documents/股票轮与上传复盘对齐开发计划.md`](../.trae/documents/股票轮与上传复盘对齐开发计划.md)
- 后端 README / API：[`../qz-backend/README.md`](../qz-backend/README.md)

---

## 业务逻辑（前端视角）

| 项 | 说明 |
|----|------|
| 数据入口 | 持仓看板「上传持有股票」→ 粘贴 data.md / CSV → `POST /api/v1/holdings/upload-snapshot` |
| 上传记录 | 侧栏「上传记录」路由为 `/trades`，实为 **快照批次** 管理，不是交易流水 |
| 主闭环 | 上传持有 → 股池/看板更新 → 上传记录按 `batchId` 发起复盘 → 个人复盘 / 完成 |
| 周计划 BUY/SELL/WATCH | 仅为 **计划意图**，不是成交 |

### 唯一「股票轮」

与后端一致：只有一个「轮」，由上传驱动（入池开轮 → 持续上传同轮 → 未包含关轮 → 再出现下一轮）。

UI 上可能出现「本轮次数」「轮回」等文案；目标为同源权威轮号。若不一致，见对齐计划（实现债）。

---

## 关键页面与路由

| 路由 | 视图 | 职责 |
|------|------|------|
| `/dashboard` | `views/dashboard/` | 持仓看板；上传持有入口 |
| `/trades` | `views/trades/` | **上传记录**（批次列表 / 复盘入口） |
| `/holding-detail` | `views/holding-detail/` | 单股持仓详情 |
| `/stock-pool` | `views/stock-pool/` | 股池管理与详情 |
| `/plans` | `views/plans/` | 周计划 / 日历 |
| `/reviews` | `views/reviews/` | 复盘列表 / 个人复盘 / 详情 |
| `/settings/*` | `views/settings/` | 配置、字典、用户等 |
| `/ai/*` | `views/ai/` | AI 技能与模式 |
| `/login` | `views/login/` | 登录 |

> 当前无独立「交易流水录入」「短信/信号」主菜单页面；残留 `api/trade.ts` 等为遗留，勿当主路径增强。

---

## 样式与留白规范

系统整体留白已压缩一半（2026-08 起固化），新建页面必须遵循：

| 场景 | 基准值 | 说明 |
|------|--------|------|
| 页面/卡片内容区 padding | `10px`（`--space-page`） | 原 20px |
| 区块之间 margin-bottom / 网格 gap | `8px`（`--space-section`） | 原 16px |
| 卡片头尾 padding | `7px 10px`（`--space-header`） | BaseCard header |
| 表单行距 | `9px` | EP `el-form-item` 已全局覆盖 |
| ≤8px 元素内部小间距 | 不变 | 按钮间隙、badge 等不压缩 |

- 全局机制在 `src/assets/styles/main.css`（CSS 变量 + Element Plus 覆盖），新页面引用变量、勿硬编码大间距。
- 登录页（`views/login`）与表格单元格 padding 豁免。
- 详细映射表与组件基准值见 `.cursor/skills/qz-base-components/SKILL.md` 的「间距规范」章节。

---

## 相关 Skills

路径相对于仓库 `docs/` 根目录。`.trae/skills/` 下有同名副本。

| Skill | 路径 | 何时使用 |
|-------|------|----------|
| **qz-planner** | `.cursor/skills/qz-planner/` | 制定开发计划、启动环境；必读 `domain-context.md` |
| **qz-reference-web** | `.cursor/skills/qz-reference-web/` | 路由 / 页面 / API 模块参考（部分清单可能过时，以代码为准） |
| **qz-base-components** | `.cursor/skills/qz-base-components/` | BaseForm / BaseTable / ListPage / EditDialog 等 |
| **qz-dev-workflow** | `.cursor/skills/qz-dev-workflow/` | 四角色协作开发新功能 |
| **qz-workflow-governance** | `.cursor/skills/qz-workflow-governance/` | AI 业务工作流创建/发布/灰度/优化；开发协作流程分流 |
| **qz-reference-backend** | `.cursor/skills/qz-reference-backend/` | 联调时查后端接口与表（表数以 schema 为准） |

Cursor / Trae 中触发示例：「制定前端开发计划」「用 BaseTable 做列表页」「qz-web 路由有哪些」。
