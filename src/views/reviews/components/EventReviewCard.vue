<template>
  <!-- 关联事件卡片：统一事件筛选上下文 + 当前股票近3天公告/重要资讯 -->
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
        <ReviewEventContextSection />

        <!-- 近3天公告 / 重要资讯（妙想搜索，始终显示区块标题，内容按状态渲染） -->
        <div class="event-section news-section">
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
          <div v-if="newsLoading && visibleNews.length === 0" class="event-loading">
            <el-skeleton :rows="2" animated />
          </div>
          <div v-else-if="visibleNews.length === 0" class="news-empty">
            近3天暂无公告或重要资讯
          </div>
          <div v-else class="news-list">
            <div
              v-for="(item, idx) in visibleNews"
              :key="newsKey(item, idx)"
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
              <div
                class="news-item__title-row"
                :class="{ 'is-clickable': hasNewsDetail(item) }"
                :title="hasNewsDetail(item) ? '点击展开 / 收起内容' : undefined"
                @click="hasNewsDetail(item) && toggleNews(newsKey(item, idx))"
              >
                <el-icon
                  v-if="hasNewsDetail(item)"
                  class="news-item__arrow"
                  :class="{ 'is-expanded': expandedNewsKeys.has(newsKey(item, idx)) }"
                ><ArrowRight /></el-icon>
                <div class="news-item__title" :title="item.title">{{ item.title }}</div>
              </div>
              <el-collapse-transition>
                <div v-show="expandedNewsKeys.has(newsKey(item, idx))" class="news-item__detail">
                  <div v-if="item.summary" class="news-item__summary">{{ item.summary }}</div>
                  <div v-if="item.sourceUrl" class="news-item__actions">
                    <a
                      :href="item.sourceUrl"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="news-item__link"
                    >
                      查看原文 <el-icon><Link /></el-icon>
                    </a>
                    <button
                      class="news-item__blacklist"
                      :title="`拉黑来源：${getNewsDomain(item.sourceUrl) || item.sourceUrl}`"
                      @click="handleBlacklistSource(item)"
                    >
                      拉黑 <el-icon><CircleClose /></el-icon>
                    </button>
                  </div>
                </div>
              </el-collapse-transition>
            </div>
          </div>
        </div>

        <el-empty
          v-if="!newsLoading && visibleNews.length === 0 && !currentStockEvents.length"
          description="该股票暂无纳入关联事件，且近3天暂无公告或重要资讯"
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
import { ArrowDown, ArrowRight, Loading, Link, CircleClose } from '@element-plus/icons-vue'
import { usePersonalReviewContext } from '../composables/usePersonalReviewContext'
import { newsTypeLabel, newsTypeTagType } from '../reviewFormatters'
import { blacklistNewsSource } from '@/api/stockNews'
import ReviewEventContextSection from './ReviewEventContextSection.vue'

const {
  sectionCollapseMap, toggleSection,
  currentStockEvents,
  currentStockRecentNews, newsLoading,
} = usePersonalReviewContext()

const expandedNewsKeys = ref(new Set())

function toggleNews(key) {
  const next = new Set(expandedNewsKeys.value)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  expandedNewsKeys.value = next
}

function newsKey(item, idx) {
  return `${item.date}-${item.title}-${idx}`
}

function hasNewsDetail(item) {
  return Boolean(item.summary || item.sourceUrl)
}

const blacklistedDomainsRef = ref(new Set())

function getNewsDomain(url) {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '')
  } catch {
    return ''
  }
}

const visibleNews = computed(() =>
  currentStockRecentNews.value.filter((item) => {
    if (!item.sourceUrl) return true
    const domain = getNewsDomain(item.sourceUrl)
    if (!domain) return true
    return !blacklistedDomainsRef.value.has(domain)
  }),
)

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
    return
  }
  try {
    const res = await blacklistNewsSource(item.sourceUrl, item.institution || undefined)
    if (res.code !== 0 || !res.data) {
      ElMessage.error(res.message || '拉黑数据源失败')
      return
    }
    blacklistedDomainsRef.value = new Set(blacklistedDomainsRef.value).add(res.data.domain)
    ElMessage.success('已拉黑数据源')
  } catch {
    /* 拦截器已提示 */
  }
}
</script>

<style scoped>
@import './collapseCard.css';

.event-review-card {
  margin-bottom: 6px;
}
.event-badge {
  margin-left: 8px;
}
.event-loading {
  padding: 8px;
}
.event-section__title {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 10px 0 6px;
  font-size: 13px;
  font-weight: 600;
}
.news-loading-tag {
  margin-left: auto;
}
.news-empty {
  padding: 8px 0;
  font-size: 12px;
  color: var(--text-secondary, #909399);
}
.news-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.news-item {
  padding: 8px;
  border: 1px solid var(--border-lighter, #ebeef5);
  border-radius: 4px;
}
.news-item__header {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 4px;
}
.news-item__date {
  margin-left: auto;
  font-size: 12px;
  color: var(--text-secondary, #909399);
}
.news-item__title-row {
  display: flex;
  align-items: center;
  gap: 4px;
}
.news-item__title-row.is-clickable {
  cursor: pointer;
}
.news-item__title {
  font-size: 13px;
  line-height: 1.5;
}
.news-item__detail {
  margin-top: 6px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-regular, #606266);
}
.news-item__actions {
  display: flex;
  gap: 12px;
  margin-top: 4px;
}
.news-item__link {
  color: var(--el-color-primary);
  text-decoration: none;
}
.news-item__blacklist {
  background: none;
  border: none;
  color: var(--el-color-danger);
  cursor: pointer;
  padding: 0;
  font-size: 12px;
}
</style>
