<template>
  <!-- 关联事件卡片：当前股票关联的事件及最新进展（AI建议/状态/评估时间） -->
  <div class="collapse-card event-review-card" data-toc-key="eventTracking">
    <div class="collapse-card__header" @click="toggleSection('eventTracking')">
      <span class="collapse-card__title">
        关联事件
        <el-badge
          v-if="currentStockEvents.length > 0"
          :value="currentStockEvents.length"
          type="warning"
          class="event-badge"
        />
      </span>
      <el-icon class="collapse-card__arrow" :class="{ 'is-expanded': sectionCollapseMap.eventTracking }">
        <ArrowDown />
      </el-icon>
    </div>
    <el-collapse-transition>
      <div v-show="sectionCollapseMap.eventTracking" class="collapse-card__body">
        <!-- 关联事件加载骨架 -->
        <div v-if="eventsLoading && currentStockEvents.length === 0" class="event-loading">
          <el-skeleton :rows="2" animated />
        </div>
        <!-- 用户创建的关联事件列表（有则展示） -->
        <div v-else-if="currentStockEvents.length > 0" class="event-section">
          <div class="event-section__title">
            <span>关联事件</span>
            <el-badge
              :value="currentStockEvents.length"
              type="warning"
              class="event-badge"
            />
          </div>
          <div class="event-list">
            <div
              v-for="evt in currentStockEvents"
              :key="evt.id"
              class="event-item"
            >
              <div class="event-item__header">
                <span class="event-item__title">{{ evt.title }}</span>
                <el-tag size="small" :type="evtLevelTagType(evt.level)">{{ evtLevelLabel(evt.level) }}</el-tag>
                <el-tag size="small" :type="evtStatusTagType(evt.status)">{{ evtStatusLabel(evt.status) }}</el-tag>
                <el-tag size="small" :type="evtAiEvalTagType(evt.aiEvalStatus)" effect="plain">
                  {{ evtAiEvalLabel(evt.aiEvalStatus) }}
                </el-tag>
                <span v-if="evt.impact" class="event-item__impact" :class="evtImpactClass(evt.impact)">
                  {{ evt.impact }}
                </span>
                <span class="event-item__time">
                  关注 {{ formatDateOnly(evt.followedAt) }}
                  <template v-if="evt.evaluatedAt"> · 评估 {{ formatDateOnly(evt.evaluatedAt) }}</template>
                </span>
              </div>
              <el-tooltip
                v-if="evt.aiSuggest"
                :content="evt.aiSuggest"
                placement="top"
                :show-after="400"
              >
                <div class="event-item__suggest">{{ evt.aiSuggest }}</div>
              </el-tooltip>
            </div>
          </div>
        </div>

        <!-- 近3天公告 / 重要资讯（妙想搜索，始终显示区块标题，内容按状态渲染） -->
        <div class="event-section news-section" :class="{ 'is-divider': currentStockEvents.length > 0 }">
          <div class="event-section__title">
            <span>近3天公告 / 重要资讯</span>
            <el-badge
              v-if="visibleNews.length > 0"
              :value="visibleNews.length"
              type="primary"
              class="event-badge"
            />
            <el-tag v-if="newsLoading" size="small" type="info" effect="plain" class="news-loading-tag">
              <el-icon class="is-loading"><Loading /></el-icon>
              &nbsp;妙想搜索中…
            </el-tag>
          </div>
          <!-- 公告加载骨架 -->
          <div v-if="newsLoading && visibleNews.length === 0" class="event-loading">
            <el-skeleton :rows="2" animated />
          </div>
          <!-- 公告空态：仅当完全无内容且非 loading 时给出文字提示 -->
          <div v-else-if="visibleNews.length === 0" class="news-empty">
            近3天暂无公告或重要资讯
          </div>
          <!-- 公告列表 -->
          <div v-else class="news-list">
            <div
              v-for="(item, idx) in visibleNews"
              :key="`${item.date}-${item.title}-${idx}`"
              class="news-item"
            >
              <div class="news-item__header">
                <el-tag size="small" :type="newsTypeTagType(item.type)" effect="light">
                  {{ newsTypeLabel(item.type) }}
                </el-tag>
                <el-tag v-if="item.rating" size="small" type="warning" effect="plain">
                  {{ item.rating }}
                </el-tag>
                <el-tag v-if="item.institution" size="small" type="info" effect="plain">
                  {{ item.institution }}
                </el-tag>
                <span class="news-item__date">{{ item.date }}</span>
              </div>
              <div class="news-item__title" :title="item.title">{{ item.title }}</div>
              <el-tooltip
                v-if="item.summary"
                :content="item.summary"
                placement="top"
                :show-after="500"
              >
                <div class="news-item__summary">{{ item.summary }}</div>
              </el-tooltip>
              <div v-if="item.sourceUrl" class="news-item__actions">
                <a
                  :href="item.sourceUrl"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="news-item__link"
                >
                  查看原文 <el-icon><Link /></el-icon>
                </a>
                <!-- 一键拉黑：把来源域名写入新闻源黑名单字典 -->
                <button
                  class="news-item__blacklist"
                  :title="`拉黑来源：${getNewsDomain(item.sourceUrl) || item.sourceUrl}`"
                  @click="handleBlacklistSource(item)"
                >
                  拉黑 <el-icon><CircleClose /></el-icon>
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- 完全空态：用户关联事件为空 && 公告资讯也为空（且加载完成）→ 替代之前的 el-empty -->
        <el-empty
          v-if="
            !eventsLoading &&
            !newsLoading &&
            currentStockEvents.length === 0 &&
            visibleNews.length === 0
          "
          description="该股票暂无关联事件，且近3天暂无公告或重要资讯"
          :image-size="60"
        />
      </div>
    </el-collapse-transition>
  </div>
</template>

<script setup>
defineOptions({ name: 'EventReviewCard' })

import { ref, computed } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ArrowDown, Loading, Link, CircleClose } from '@element-plus/icons-vue'
import { usePersonalReviewContext } from '../composables/usePersonalReviewContext'
import {
  formatDateOnly, evtImpactClass, newsTypeLabel, newsTypeTagType,
} from '../reviewFormatters'
import {
  levelLabel as evtLevelLabel,
  levelTagType as evtLevelTagType,
  statusLabel as evtStatusLabel,
  statusTagType as evtStatusTagType,
  aiEvalLabel as evtAiEvalLabel,
  aiEvalTagType as evtAiEvalTagType,
} from '@/utils/investmentEvent'
import { blacklistNewsSource } from '@/api/stockNews'

/** 个人复盘共享上下文 */
const {
  sectionCollapseMap, toggleSection,
  currentStockEvents, eventsLoading,
  currentStockRecentNews, newsLoading,
} = usePersonalReviewContext()

/** 本页已拉黑的来源域名集合：拉黑成功后本地立即过滤，后续查询由后端黑名单兜底 */
const blacklistedDomainsRef = ref(new Set())

/** 从资讯链接提取裸域名（与后端逻辑一致：hostname 小写、去 www. 前缀） */
function getNewsDomain(url) {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '')
  } catch {
    return ''
  }
}

/** 当前股票资讯列表（过滤掉本页已拉黑域名的条目） */
const visibleNews = computed(() =>
  currentStockRecentNews.value.filter((item) => {
    if (!item.sourceUrl) return true
    const domain = getNewsDomain(item.sourceUrl)
    if (!domain) return true
    return !blacklistedDomainsRef.value.has(domain)
  }),
)

/** 一键拉黑数据源：确认后写入黑名单字典，并本地移除该来源全部条目 */
async function handleBlacklistSource(item) {
  const domain = getNewsDomain(item.sourceUrl)
  if (!domain) return
  try {
    await ElMessageBox.confirm(
      `确定将来源域名「${domain}」加入黑名单吗？拉黑后该来源的资讯将不再展示，可在 系统设置 → 数据字典 → 新闻源黑名单 中管理。`,
      '拉黑数据源',
      { type: 'warning', confirmButtonText: '拉黑', cancelButtonText: '取消' },
    )
  } catch {
    return // 用户取消
  }
  try {
    const res = await blacklistNewsSource(item.sourceUrl, item.institution || undefined)
    if (res.code !== 0 || !res.data) {
      ElMessage.error(res.message || '拉黑数据源失败')
      return
    }
    // 本地立即过滤该域名全部条目（避免重新请求妙想）
    blacklistedDomainsRef.value = new Set(blacklistedDomainsRef.value).add(res.data.domain)
    if (res.data.duplicated) {
      ElMessage.info(`来源「${res.data.label}」已在黑名单中`)
    } else {
      ElMessage.success(`已拉黑来源「${res.data.label}」`)
    }
  } catch {
    // 网络异常已由全局拦截器提示
  }
}
</script>

<style scoped>
@import './collapseCard.css';

/* ===== 关联事件卡片 ===== */
.event-review-card {
  margin-bottom: 6px;
}

.event-badge {
  margin-left: 8px;
}

.event-loading {
  padding: 8px;
}

.event-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.event-item {
  padding: 10px 6px;
  background: var(--fill-color-light, #fafafa);
  border: 1px solid var(--border-lighter, var(--border));
  border-radius: 4px;
}

.event-item__header {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 4px;
}

.event-item__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary, var(--text-primary));
}

.event-item__impact {
  font-size: 12px;
  font-weight: 600;
  padding: 0 6px;
  border-radius: 2px;
  background: var(--el-fill-color-light);
}

.event-item__impact.impact-up {
  color: var(--rise);
}

.event-item__impact.impact-down {
  color: var(--fall);
}

.event-item__impact.impact-flat {
  color: var(--text-secondary, var(--text-tertiary));
}

.event-item__time {
  margin-left: auto;
  font-size: 11px;
  color: var(--text-secondary, var(--text-tertiary));
}

.event-item__suggest {
  font-size: 12px;
  color: var(--text-regular, var(--text-secondary));
  line-height: 1.5;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

/* ===== 子区块：用于拆分关联事件和公告资讯 ===== */
.event-section + .event-section {
  margin-top: 8px;
}

.event-section.is-divider {
  padding-top: 8px;
  border-top: 1px dashed var(--border-lighter, var(--border));
}

.event-section__title {
  display: flex;
  align-items: center;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary, var(--text-primary));
  margin-bottom: 10px;
}

.news-loading-tag {
  margin-left: 12px;
  display: inline-flex;
  align-items: center;
}

/* ===== 近3天公告 / 重要资讯 ===== */
.news-empty {
  font-size: 12px;
  color: var(--text-secondary, var(--text-tertiary));
  text-align: center;
  padding: 6px 0;
  background: var(--fill-color-lighter, #fafcff);
  border-radius: 4px;
}

.news-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.news-item {
  padding: 10px 6px;
  background: #fff;
  border: 1px solid var(--border-lighter, var(--border));
  border-left: 3px solid var(--el-color-primary, var(--info));
  border-radius: 4px;
  transition: box-shadow .15s ease, transform .15s ease;
}

.news-item:hover {
  box-shadow: 0 2px 8px rgba(0, 0, 0, .06);
}

.news-item__header {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 6px;
}

.news-item__date {
  margin-left: auto;
  font-size: 11px;
  color: var(--text-secondary, var(--text-tertiary));
}

.news-item__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary, var(--text-primary));
  line-height: 1.5;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  margin-bottom: 4px;
}

.news-item__summary {
  font-size: 12px;
  color: var(--text-regular, var(--text-secondary));
  line-height: 1.6;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  margin-bottom: 4px;
}

.news-item__actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.news-item__link {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 12px;
  color: var(--el-color-primary, var(--info));
  text-decoration: none;
}

.news-item__link:hover {
  text-decoration: underline;
}

/* 一键拉黑按钮：与「查看原文」同级的链接样式，danger 色 */
.news-item__blacklist {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 12px;
  padding: 0;
  border: none;
  background: none;
  cursor: pointer;
  color: var(--el-color-info, var(--text-secondary));
}

.news-item__blacklist:hover {
  color: var(--el-color-danger, var(--danger));
}
</style>
