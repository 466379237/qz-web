/**
 * 热点风向 — 前4板块推荐股票与 ETF
 * 由 mx-xuangu / mx-data 拉取后固化（密钥不下发前端）
 * 拉取时间：2026-08-07 15:18:37
 */

import type { HotspotPeriod } from './hotspotsChartData'

export interface RecommendStock {
  code: string
  name: string
  changePct: number | null
}

export interface RecommendEtf {
  code: string
  name: string
  changePct: number | null
}

export interface SectorRecommend {
  sectorName: string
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
  fetchedAt: "2026-08-07 15:18:37",
  source: "mx-xuangu+mx-data",
  today: [
    {
      sectorName: "稀土",
      stocks: [
        {
          code: "688020",
          name: "方邦股份",
          changePct: 20.0
        },
        {
          code: "000831",
          name: "中国稀土",
          changePct: 10.0
        },
        {
          code: "002943",
          name: "宇晶股份",
          changePct: 10.0
        },
        {
          code: "600206",
          name: "有研新材",
          changePct: 10.0
        },
        {
          code: "301141",
          name: "中科磁业",
          changePct: 9.88
        }
      ],
      etfs: [
        {
          code: "516780",
          name: "华泰柏瑞中证稀土产业交易型开放式指数证券投资基金",
          changePct: 0.6792
        }
      ]
    },
    {
      sectorName: "医药生物",
      stocks: [
        {
          code: "300363",
          name: "博腾股份",
          changePct: 20.02
        },
        {
          code: "301234",
          name: "五洲医疗",
          changePct: 20.01
        },
        {
          code: "688073",
          name: "毕得医药",
          changePct: 20.01
        },
        {
          code: "688137",
          name: "近岸蛋白",
          changePct: 20.01
        },
        {
          code: "301047",
          name: "义翘神州",
          changePct: 20.0
        }
      ],
      etfs: []
    },
    {
      sectorName: "半导体",
      stocks: [
        {
          code: "301707",
          name: "N展芯",
          changePct: 396.89
        },
        {
          code: "920178",
          name: "锐翔智能",
          changePct: 20.21
        },
        {
          code: "688419",
          name: "耐科装备",
          changePct: 20.0
        },
        {
          code: "688693",
          name: "锴威特",
          changePct: 19.99
        },
        {
          code: "300400",
          name: "劲拓股份",
          changePct: 17.76
        }
      ],
      etfs: [
        {
          code: "512480",
          name: "国联安中证全指半导体产品与设备交易型开放式指数证券投资基金",
          changePct: 1.584
        }
      ]
    },
    {
      sectorName: "电子",
      stocks: [
        {
          code: "301707",
          name: "N展芯",
          changePct: 396.89
        },
        {
          code: "300916",
          name: "朗特智能",
          changePct: 20.0
        },
        {
          code: "301366",
          name: "一博科技",
          changePct: 20.0
        },
        {
          code: "688020",
          name: "方邦股份",
          changePct: 20.0
        },
        {
          code: "688419",
          name: "耐科装备",
          changePct: 20.0
        }
      ],
      etfs: [
        {
          code: "159997",
          name: "天弘中证电子交易型开放式指数证券投资基金",
          changePct: 1.168
        }
      ]
    }
  ],
  week: [
    {
      sectorName: "电子",
      stocks: [
        {
          code: "301707",
          name: "N展芯",
          changePct: 396.89
        },
        {
          code: "300916",
          name: "朗特智能",
          changePct: 20.0
        },
        {
          code: "301366",
          name: "一博科技",
          changePct: 20.0
        },
        {
          code: "688020",
          name: "方邦股份",
          changePct: 20.0
        },
        {
          code: "688419",
          name: "耐科装备",
          changePct: 20.0
        }
      ],
      etfs: [
        {
          code: "159997",
          name: "天弘中证电子交易型开放式指数证券投资基金",
          changePct: 1.168
        }
      ]
    },
    {
      sectorName: "通信",
      stocks: [
        {
          code: "002194",
          name: "武汉凡谷",
          changePct: 10.01
        },
        {
          code: "001267",
          name: "汇绿生态",
          changePct: 10.0
        },
        {
          code: "002281",
          name: "光迅科技",
          changePct: 10.0
        },
        {
          code: "002792",
          name: "通宇通讯",
          changePct: 10.0
        },
        {
          code: "688313",
          name: "仕佳光子",
          changePct: 7.54
        }
      ],
      etfs: [
        {
          code: "515880",
          name: "国泰中证全指通信设备交易型开放式指数证券投资基金",
          changePct: 1.864
        }
      ]
    },
    {
      sectorName: "计算机",
      stocks: [
        {
          code: "688296",
          name: "和达科技",
          changePct: 11.31
        },
        {
          code: "688479",
          name: "友车科技",
          changePct: 10.39
        },
        {
          code: "603660",
          name: "苏州科达",
          changePct: 10.0
        },
        {
          code: "920090",
          name: "*ST同辉",
          changePct: 7.9
        },
        {
          code: "603990",
          name: "麦迪科技",
          changePct: 7.78
        }
      ],
      etfs: [
        {
          code: "159998",
          name: "天弘中证计算机主题交易型开放式指数证券投资基金",
          changePct: -0.7547
        }
      ]
    },
    {
      sectorName: "机械设备",
      stocks: [
        {
          code: "920178",
          name: "锐翔智能",
          changePct: 20.21
        },
        {
          code: "300400",
          name: "劲拓股份",
          changePct: 17.76
        },
        {
          code: "688813",
          name: "泰金新能",
          changePct: 17.69
        },
        {
          code: "688485",
          name: "九州一轨",
          changePct: 12.39
        },
        {
          code: "301392",
          name: "汇成真空",
          changePct: 11.63
        }
      ],
      etfs: []
    }
  ],
  month: [
    {
      sectorName: "航运",
      stocks: [
        {
          code: "600522",
          name: "中天科技",
          changePct: 4.27
        },
        {
          code: "300873",
          name: "海晨股份",
          changePct: 2.87
        },
        {
          code: "920571",
          name: "国航远洋",
          changePct: 1.74
        },
        {
          code: "600026",
          name: "中远海能",
          changePct: 1.37
        },
        {
          code: "002685",
          name: "华东重机",
          changePct: 1.31
        }
      ],
      etfs: []
    },
    {
      sectorName: "石油石化",
      stocks: [
        {
          code: "300191",
          name: "潜能恒信",
          changePct: 3.54
        },
        {
          code: "000703",
          name: "恒逸石化",
          changePct: 2.97
        },
        {
          code: "600346",
          name: "恒力石化",
          changePct: 2.52
        },
        {
          code: "002408",
          name: "齐翔腾达",
          changePct: 1.98
        },
        {
          code: "603727",
          name: "博迈科",
          changePct: 1.9
        }
      ],
      etfs: []
    },
    {
      sectorName: "白酒",
      stocks: [
        {
          code: "002374",
          name: "中锐股份",
          changePct: 3.82
        },
        {
          code: "000568",
          name: "泸州老窖",
          changePct: 1.87
        },
        {
          code: "000596",
          name: "古井贡酒",
          changePct: 1.71
        },
        {
          code: "600252",
          name: "中恒集团",
          changePct: 1.36
        },
        {
          code: "600467",
          name: "好当家",
          changePct: 1.33
        }
      ],
      etfs: []
    },
    {
      sectorName: "美容护理",
      stocks: [
        {
          code: "603983",
          name: "丸美生物",
          changePct: 6.71
        },
        {
          code: "920982",
          name: "锦波生物",
          changePct: 5.31
        },
        {
          code: "001328",
          name: "登康口腔",
          changePct: 2.95
        },
        {
          code: "300896",
          name: "爱美客",
          changePct: 2.59
        },
        {
          code: "603059",
          name: "倍加洁",
          changePct: 1.82
        }
      ],
      etfs: []
    }
  ]
}

export function getPeriodRecommends(period: HotspotPeriod): SectorRecommend[] {
  return hotspotsRecommendData[period]
}
