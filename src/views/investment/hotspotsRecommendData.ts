/**
 * 热点风向 — 前4板块推荐股票与 ETF
 * 由 mx-xuangu / mx-data 拉取后固化（密钥不下发前端）
 * 拉取时间：2026-08-11 16:59:55
 */

import type { HotspotPeriod } from './hotspotsChartData'

export interface RecommendStock {
  code: string
  name: string
  changePct: number | null
  /** AI 短评；未分析或失败为 null */
  analysis: string | null
}

export interface RecommendEtf {
  code: string
  name: string
  changePct: number | null
}

export interface SectorRecommend {
  sectorName: string
  /** 东财板块 BK 码，取不到为 null */
  sectorCode: string | null
  stocks: RecommendStock[]
  etfs: RecommendEtf[]
}

export interface HotspotsRecommendBundle {
  fetchedAt: string
  source: string
  today: SectorRecommend[]
  week: SectorRecommend[]
  month: SectorRecommend[]
}

export const hotspotsRecommendData: HotspotsRecommendBundle =
{
  "fetchedAt": "2026-08-11 16:59:55",
  "source": "mx-xuangu+mx-data",
  "today": [
    {
      "sectorName": "机器人",
      "sectorCode": "BK1408",
      "stocks": [
        {
          "code": "688017",
          "name": "绿的谐波",
          "changePct": 9.32,
          "analysis": null
        },
        {
          "code": "688218",
          "name": "江苏北人",
          "changePct": 5.76,
          "analysis": null
        },
        {
          "code": "920578",
          "name": "巨能股份",
          "changePct": 5.09,
          "analysis": null
        },
        {
          "code": "002747",
          "name": "埃斯顿",
          "changePct": 4.3,
          "analysis": null
        },
        {
          "code": "002979",
          "name": "雷赛智能",
          "changePct": 3.31,
          "analysis": null
        }
      ],
      "etfs": [
        {
          "code": "562500",
          "name": "华夏中证机器人交易型开放式指数证券投资基金",
          "changePct": -1.034
        }
      ]
    },
    {
      "sectorName": "房地产",
      "sectorCode": "BK1202",
      "stocks": [
        {
          "code": "600162",
          "name": "香江控股",
          "changePct": 10,
          "analysis": null
        },
        {
          "code": "600683",
          "name": "京投发展",
          "changePct": 9.99,
          "analysis": null
        },
        {
          "code": "000838",
          "name": "*ST发展",
          "changePct": 6.07,
          "analysis": null
        },
        {
          "code": "000517",
          "name": "荣安地产",
          "changePct": 5.5,
          "analysis": null
        },
        {
          "code": "000042",
          "name": "中洲控股",
          "changePct": 3.78,
          "analysis": null
        }
      ],
      "etfs": [
        {
          "code": "512200",
          "name": "南方中证全指房地产交易型开放式指数证券投资基金",
          "changePct": 1.478
        }
      ]
    },
    {
      "sectorName": "光伏设备",
      "sectorCode": "BK1031",
      "stocks": [
        {
          "code": "300051",
          "name": "琏升科技",
          "changePct": 7.59,
          "analysis": null
        },
        {
          "code": "300345",
          "name": "华民股份",
          "changePct": 6.91,
          "analysis": null
        },
        {
          "code": "605117",
          "name": "德业股份",
          "changePct": 6.58,
          "analysis": null
        },
        {
          "code": "300763",
          "name": "锦浪科技",
          "changePct": 5.6,
          "analysis": null
        },
        {
          "code": "300274",
          "name": "阳光电源",
          "changePct": 5.59,
          "analysis": null
        }
      ],
      "etfs": []
    },
    {
      "sectorName": "医药生物",
      "sectorCode": "BK1216",
      "stocks": [
        {
          "code": "301520",
          "name": "万邦医药",
          "changePct": 20,
          "analysis": null
        },
        {
          "code": "300158",
          "name": "振东制药",
          "changePct": 14.26,
          "analysis": null
        },
        {
          "code": "600272",
          "name": "开开实业",
          "changePct": 10.02,
          "analysis": null
        },
        {
          "code": "600721",
          "name": "百花医药",
          "changePct": 10.01,
          "analysis": null
        },
        {
          "code": "603087",
          "name": "甘李药业",
          "changePct": 10,
          "analysis": null
        }
      ],
      "etfs": []
    }
  ],
  "week": [
    {
      "sectorName": "电子",
      "sectorCode": "BK1201",
      "stocks": [
        {
          "code": "301717",
          "name": "N超纯",
          "changePct": 662.24,
          "analysis": null
        },
        {
          "code": "301566",
          "name": "达利凯普",
          "changePct": 13.21,
          "analysis": null
        },
        {
          "code": "002859",
          "name": "洁美科技",
          "changePct": 10,
          "analysis": null
        },
        {
          "code": "688449",
          "name": "联芸科技",
          "changePct": 9.99,
          "analysis": null
        },
        {
          "code": "688469",
          "name": "芯联集成-U",
          "changePct": 8.14,
          "analysis": null
        }
      ],
      "etfs": []
    },
    {
      "sectorName": "半导体",
      "sectorCode": "BK1036",
      "stocks": [
        {
          "code": "301717",
          "name": "N超纯",
          "changePct": 662.24,
          "analysis": null
        },
        {
          "code": "920510",
          "name": "丰光精密",
          "changePct": 13.93,
          "analysis": null
        },
        {
          "code": "301566",
          "name": "达利凯普",
          "changePct": 13.21,
          "analysis": null
        },
        {
          "code": "600667",
          "name": "太极实业",
          "changePct": 10.02,
          "analysis": null
        },
        {
          "code": "688449",
          "name": "联芸科技",
          "changePct": 9.99,
          "analysis": null
        }
      ],
      "etfs": []
    },
    {
      "sectorName": "建筑材料",
      "sectorCode": "BK1208",
      "stocks": [
        {
          "code": "603038",
          "name": "华立股份",
          "changePct": 5.05,
          "analysis": null
        },
        {
          "code": "301526",
          "name": "国际复材",
          "changePct": 3.33,
          "analysis": null
        },
        {
          "code": "002205",
          "name": "国统股份",
          "changePct": 2.17,
          "analysis": null
        },
        {
          "code": "600668",
          "name": "尖峰集团",
          "changePct": 2.11,
          "analysis": null
        },
        {
          "code": "601636",
          "name": "旗滨集团",
          "changePct": 1.65,
          "analysis": null
        }
      ],
      "etfs": []
    },
    {
      "sectorName": "消费电子",
      "sectorCode": "BK1037",
      "stocks": [
        {
          "code": "300461",
          "name": "田中精机",
          "changePct": 10.92,
          "analysis": null
        },
        {
          "code": "002585",
          "name": "双星新材",
          "changePct": 10.04,
          "analysis": null
        },
        {
          "code": "002859",
          "name": "洁美科技",
          "changePct": 10,
          "analysis": null
        },
        {
          "code": "603758",
          "name": "秦安股份",
          "changePct": 9.97,
          "analysis": null
        },
        {
          "code": "688469",
          "name": "芯联集成-U",
          "changePct": 8.14,
          "analysis": null
        }
      ],
      "etfs": []
    }
  ],
  "month": [
    {
      "sectorName": "有色金属",
      "sectorCode": "BK0478",
      "stocks": [
        {
          "code": "688190",
          "name": "云路股份",
          "changePct": 5.09,
          "analysis": null
        },
        {
          "code": "300811",
          "name": "铂科新材",
          "changePct": 3.01,
          "analysis": null
        },
        {
          "code": "300835",
          "name": "龙磁科技",
          "changePct": 2.99,
          "analysis": null
        },
        {
          "code": "002716",
          "name": "湖南白银",
          "changePct": 2.02,
          "analysis": null
        },
        {
          "code": "603132",
          "name": "金徽股份",
          "changePct": 1.06,
          "analysis": null
        }
      ],
      "etfs": []
    },
    {
      "sectorName": "美容护理",
      "sectorCode": "BK1035",
      "stocks": [
        {
          "code": "920165",
          "name": "N珈凯",
          "changePct": 138.53,
          "analysis": null
        },
        {
          "code": "300849",
          "name": "锦盛新材",
          "changePct": 3.55,
          "analysis": null
        },
        {
          "code": "603193",
          "name": "润本股份",
          "changePct": 2.46,
          "analysis": null
        },
        {
          "code": "920982",
          "name": "锦波生物",
          "changePct": 2.22,
          "analysis": null
        },
        {
          "code": "300955",
          "name": "嘉亨家化",
          "changePct": 1,
          "analysis": null
        }
      ],
      "etfs": []
    },
    {
      "sectorName": "石油石化",
      "sectorCode": "BK0464",
      "stocks": [
        {
          "code": "600759",
          "name": "ST洲际",
          "changePct": 9.87,
          "analysis": null
        },
        {
          "code": "300164",
          "name": "通源石油",
          "changePct": 8.97,
          "analysis": null
        },
        {
          "code": "920088",
          "name": "科力股份",
          "changePct": 8.46,
          "analysis": null
        },
        {
          "code": "600938",
          "name": "中国海油",
          "changePct": 5.31,
          "analysis": null
        },
        {
          "code": "002207",
          "name": "*ST准油",
          "changePct": 2.95,
          "analysis": null
        }
      ],
      "etfs": []
    },
    {
      "sectorName": "商贸零售",
      "sectorCode": "BK1213",
      "stocks": [
        {
          "code": "600605",
          "name": "汇通能源",
          "changePct": 8.06,
          "analysis": null
        },
        {
          "code": "002416",
          "name": "爱施德",
          "changePct": 6.41,
          "analysis": null
        },
        {
          "code": "003010",
          "name": "若羽臣",
          "changePct": 5.82,
          "analysis": null
        },
        {
          "code": "002251",
          "name": "步步高",
          "changePct": 3.73,
          "analysis": null
        },
        {
          "code": "000829",
          "name": "天音控股",
          "changePct": 3.08,
          "analysis": null
        }
      ],
      "etfs": []
    }
  ]
}

export function getPeriodRecommends(period: HotspotPeriod): SectorRecommend[] {
  return hotspotsRecommendData[period]
}
