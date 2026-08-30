<!--
 * 首页-自选/渠道商占比模块
 * 环形图展示自选（SELF_SELECT）与渠道商（非自选）持仓只数占比
-->
<template>
  <BaseCard title="自选·渠道商占比" body-padding="8px">
    <div v-if="hasData" class="ratio-wrap">
      <v-chart class="ratio-chart" :option="chartOption" :autoresize="true" />
      <div class="ratio-legend">
        <div class="ratio-legend__item">
          <span class="ratio-dot ratio-dot--self" />自选
          <span class="ratio-legend__pct">{{ percentText(selfRatio) }}</span>
        </div>
        <div class="ratio-legend__item">
          <span class="ratio-dot ratio-dot--channel" />渠道商
          <span class="ratio-legend__pct">{{ percentText(channelRatio) }}</span>
        </div>
      </div>
    </div>
    <el-empty v-else description="暂无持仓，无法计算占比" :image-size="60" />
  </BaseCard>
</template>

<script setup lang="ts">
defineOptions({ name: 'SourceRatioCard' })

import { computed } from 'vue'
import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { PieChart } from 'echarts/charts'
import { TooltipComponent, LegendComponent } from 'echarts/components'
import VChart from 'vue-echarts'
import type { EChartsOption } from 'echarts'
import { BaseCard } from '@/components/base'
import type { HomeSourceRatios } from '@/types'

use([CanvasRenderer, PieChart, TooltipComponent, LegendComponent])

const props = defineProps<{
  /** 自选/渠道商占比（按持仓只数） */
  ratios: HomeSourceRatios
}>()

const selfRatio = computed(() => props.ratios?.selfSelectRatio || 0)
const channelRatio = computed(() => props.ratios?.channelRatio || 0)
const hasData = computed(() => props.ratios?.sourceStats?.length > 0)

/** 占比转百分比文案 */
function percentText(ratio: number): string {
  return `${(ratio * 100).toFixed(1)}%`
}

/** 来源中文名映射 */
function sourceLabel(source: string): string {
  const map: Record<string, string> = {
    SELF_SELECT: '自选',
    NORTH_MASTER: '北向大师',
    RIDE_THE_WIND: '乘风而上',
    MORNING_STAR: '早盘之星',
  }
  return map[source] || source
}

/** 环形图配置：自选=蓝、渠道商=橙，中心展示总数 */
const chartOption = computed<EChartsOption>(() => {
  const sourceStats = props.ratios?.sourceStats || []
  // tooltip 明细：各来源只数
  const detailRows = sourceStats.map(s => `${sourceLabel(s.source)}：${s.count} 只`).join('<br/>')
  return {
    tooltip: {
      trigger: 'item',
      formatter: (p: any) => {
        return `${p.marker}${p.name}：${p.value} 只（${p.percent}%）<br/>${detailRows}`
      },
    },
    legend: { show: false },
    series: [
      {
        type: 'pie',
        radius: ['58%', '82%'],
        center: ['50%', '50%'],
        avoidLabelOverlap: false,
        itemStyle: { borderRadius: 6, borderColor: '#fff', borderWidth: 2 },
        label: { show: false },
        emphasis: { label: { show: false } },
        data: [
          { value: Math.round(selfRatio.value * 100) / 100, name: '自选', itemStyle: { color: '#409EFF' } },
          { value: Math.round(channelRatio.value * 100) / 100, name: '渠道商', itemStyle: { color: '#FA8C16' } },
        ],
      },
    ],
  }
})
</script>

<style scoped>
.ratio-wrap {
  display: flex;
  flex-direction: column;
  align-items: center;
}

.ratio-chart {
  width: 100%;
  height: 180px;
}

.ratio-legend {
  display: flex;
  gap: 10px;
  margin-top: 8px;
  font-size: 13px;
}

.ratio-legend__item {
  display: flex;
  align-items: center;
  gap: 6px;
}

.ratio-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  display: inline-block;
}

.ratio-dot--self {
  background: var(--info);
}

.ratio-dot--channel {
  background: #FA8C16;
}

.ratio-legend__pct {
  font-weight: 600;
}
</style>
