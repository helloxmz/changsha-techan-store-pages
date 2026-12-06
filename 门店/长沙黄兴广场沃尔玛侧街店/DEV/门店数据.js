// 平面与模型共用的布局。x / y / w / d 为图面单位，高度为米。
const storeData = {
  "fixtures": [
    {
      "name": "01 临街入口",
      "info": "门头宽 3.40 m，进深 0.80 m。卷帘门净宽待量。",
      "x": 196,
      "y": 2183,
      "w": 862,
      "d": 74,
      "id": "01"
    },
    {
      "name": "02 酱板鸭冷柜",
      "info": "1.50 × 0.80 m，入口左侧横摆，朝街。",
      "x": 196,
      "y": 1768,
      "w": 382,
      "d": 214,
      "id": "02",
      "height": 0.88,
      "componentId": "duck-cooler"
    },
    {
      "name": "03 台式真空机",
      "info": "沿墙 0.40 m，横向约 0.38 m。位于 09A 和 10 之间，操作面朝过道。设备与底台总高约 1.12 m（示意）。",
      "x": 90,
      "y": 222,
      "w": 96,
      "d": 107,
      "id": "03-vacuum",
      "componentId": "tabletop-vacuum"
    },
    {
      "name": "03 可移动小桌",
      "info": "沿墙长 0.54 m，横向约 0.38 m，接在 09C 展柜靠门端。",
      "x": 90,
      "y": 1640,
      "w": 96,
      "d": 144.72,
      "id": "03-table",
      "componentId": "side-table"
    },
    {
      "name": "04 挂腊肉架",
      "info": "约 1.76 × 0.24 m，从入口右墙起排。柜高 2.15 m，设三排横向木挂杆，柜顶陈列礼品盒。",
      "x": 998,
      "y": 1509,
      "w": 60,
      "d": 473,
      "id": "04",
      "height": 2.15,
      "componentId": "cured-meat-rack"
    },
    {
      "name": "04 接油槽",
      "info": "约 1.59 × 0.10 m，位于挂架下方。",
      "x": 972,
      "y": 1533,
      "w": 26,
      "d": 425,
      "id": "04-tray",
      "componentId": "drip-tray"
    },
    {
      "name": "05 辣椒酱柜",
      "info": "约 1.31 × 0.80 m，三行货位，靠右墙。带门底柜高 0.70 m，与 05A 上柜组合总高 2.15 m。",
      "x": 853,
      "y": 1158,
      "w": 205,
      "d": 351,
      "id": "05",
      "height": 0.7,
      "componentId": "wall-base",
      "trayRows": 3
    },
    {
      "name": "06 包装特产柜",
      "info": "约 1.72 × 0.80 m，店尾端接 12。带门底柜高 0.70 m，与 06A 上柜组合总高 2.15 m。",
      "x": 853,
      "y": 590,
      "w": 205,
      "d": 461,
      "id": "06",
      "height": 0.7,
      "componentId": "wall-base"
    },
    {
      "name": "05A 上层贴墙浅柜",
      "info": "进深 0.20 m。下方带门底柜 0.70 m，上方展示柜 1.45 m，总高 2.15 m。05 台面至第一块层板底面净高 0.40 m，第一层通开，上方另设三层两列展示格。",
      "x": 1007,
      "y": 1162,
      "w": 49,
      "d": 343,
      "id": "05A",
      "componentId": "upper-display"
    },
    {
      "name": "06A 上层贴墙浅柜",
      "info": "进深 0.20 m。下方带门底柜 0.70 m，上方展示柜 1.45 m，总高 2.15 m。06 台面至第一块层板底面净高 0.40 m，第一层通开，上方另设三层两列展示格。",
      "x": 1007,
      "y": 594,
      "w": 49,
      "d": 453,
      "id": "06A",
      "componentId": "upper-display"
    },
    {
      "name": "落地式封罐机",
      "info": "沿墙约 0.40 m，位于 05 和 06 之间，操作面朝过道。封罐机独立落地，整机总高约 1.29 m（示意）。",
      "x": 956,
      "y": 1051,
      "w": 102,
      "d": 107,
      "id": "sealer",
      "componentId": "floor-sealer"
    },
    {
      "name": "07 米酒与糕点柜",
      "info": "约 1.72 × 0.80 m，左边与 08 对齐。柜体高 0.70 m。两侧长边均设绿色柜门。",
      "x": 379,
      "y": 1122,
      "w": 205,
      "d": 462,
      "id": "07",
      "height": 0.7,
      "componentId": "double-sided-cabinet"
    },
    {
      "name": "08 三层八边形环岛",
      "info": "外廓约 2.28 × 1.13 m，实心三层阶梯，上面两层各高 0.30 m。两侧最窄净距各约 0.70 m。总高 1.30 m。",
      "x": 379,
      "y": 312,
      "w": 287,
      "d": 610,
      "id": "08",
      "height": 1.3,
      "componentId": "tiered-island"
    },
    {
      "name": "09A 小吃斜柜",
      "info": "约 1.52 × 0.40 m。左墙独立展柜。下方带门底柜 0.70 m，上方展示柜 1.45 m，总高 2.15 m。上柜分为 7 列 × 4 层，共 28 格，每格净宽 0.20 m、净高 0.25 m，竖板厚 0.015 m。",
      "x": 90,
      "y": 329,
      "w": 102,
      "d": 408.5,
      "id": "09A",
      "componentId": "slanted-display",
      "grid": {
        "columns": 7,
        "rows": 4,
        "clearWidth": 0.2,
        "clearHeight": 0.25,
        "panelThickness": 0.015
      }
    },
    {
      "name": "09B 包装酱板鸭柜",
      "info": "约 1.81 × 0.25 m。左墙独立展柜。下方带门底柜 0.70 m，上方展示柜 1.45 m，总高 2.15 m。上柜沿柜长分为左右两格。",
      "x": 90,
      "y": 737.5,
      "w": 64,
      "d": 484.5,
      "id": "09B",
      "componentId": "wall-display"
    },
    {
      "name": "09C 包装辣酱柜",
      "info": "约 1.56 × 0.25 m。左墙独立展柜。下方带门底柜 0.70 m，上方展示柜 1.45 m，总高 2.15 m。上柜沿柜长分为左右两格。",
      "x": 90,
      "y": 1222,
      "w": 64,
      "d": 418,
      "id": "09C",
      "componentId": "wall-display"
    },
    {
      "name": "10 收银打包台",
      "info": "约 0.60 × 0.30 m，靠左墙店尾。",
      "x": 90,
      "y": 142,
      "w": 153,
      "d": 80,
      "id": "10",
      "height": 0.94,
      "componentId": "machine-stand"
    },
    {
      "name": "11 靠墙长椅",
      "info": "长 2.00 m，深约 0.29 m，沿仓库右墙。椅面下方留空，由三个支撑脚托住。",
      "x": 481.105,
      "y": -484,
      "w": 74,
      "d": 536,
      "id": "11",
      "height": 0.46,
      "componentId": "wall-bench"
    },
    {
      "name": "12 店尾商品架",
      "info": "约 2.01 × 0.27 m，两端分别接走廊交界和 06。下方带门底柜 0.70 m，上方展示柜 1.45 m，总高 2.15 m。",
      "x": 988,
      "y": 52,
      "w": 70,
      "d": 538,
      "id": "12",
      "componentId": "wall-display",
      "side": "right"
    },
    {
      "name": "小仓库",
      "info": "2.00 × 1.50 m，位于收银台后方。",
      "x": 90,
      "y": -484,
      "w": 382.105,
      "d": 536,
      "id": "storage"
    },
    {
      "name": "长椅小桌 1",
      "info": "单张暂按 0.50 × 0.25 m。",
      "x": 613.105,
      "y": -464,
      "w": 64,
      "d": 135,
      "id": "11-table-1",
      "componentId": "side-table"
    },
    {
      "name": "长椅小桌 2",
      "info": "单张暂按 0.50 × 0.25 m。",
      "x": 613.105,
      "y": -283,
      "w": 64,
      "d": 135,
      "id": "11-table-2",
      "componentId": "side-table"
    },
    {
      "name": "长椅小桌 3",
      "info": "单张暂按 0.50 × 0.25 m。",
      "x": 613.105,
      "y": -102,
      "w": 64,
      "d": 135,
      "id": "11-table-3",
      "componentId": "side-table"
    },
    {
      "id": "storage-wall-display",
      "componentId": "changsha-wall-display",
      "name": "小仓库长沙主题墙",
      "info": "长椅上方的长沙拼板、酱妹陀 Logo 和墙挂包装盒。",
      "x": 482.12394736842106,
      "y": -226,
      "mountCenter": 1.47
    }
  ],
  "points": [
    {
      "code": "P01",
      "x": 255,
      "y": 1768,
      "text": "P01 02 冷柜",
      "direction": null
    },
    {
      "code": "P09",
      "x": 443,
      "y": 1768,
      "text": "P09 02 冷柜",
      "direction": null
    },
    {
      "code": "P02",
      "x": 90,
      "y": 171,
      "text": "P02 10 收银台",
      "direction": null
    },
    {
      "code": "P12",
      "x": 90,
      "y": 206,
      "text": "P12 10 收银台",
      "direction": null
    },
    {
      "code": "P03",
      "x": 90,
      "y": 275,
      "text": "P03 03 真空机",
      "direction": null
    },
    {
      "code": "P04",
      "x": 1058,
      "y": 1104,
      "text": "P04 封罐机预留",
      "direction": null
    },
    {
      "code": "P05",
      "x": 1058,
      "y": 1620,
      "text": "P05 04 挂架备用",
      "direction": null
    },
    {
      "code": "P07",
      "x": 472.105,
      "y": -138,
      "text": "P07 11 长椅区",
      "direction": null
    },
    {
      "code": "P10",
      "x": 472.105,
      "y": -68,
      "text": "P10 11 长椅区",
      "direction": null
    },
    {
      "code": "P08",
      "x": 90,
      "y": -338,
      "text": "P08 小仓库",
      "direction": null
    },
    {
      "code": "P11",
      "x": 90,
      "y": -100,
      "text": "P11 小仓库",
      "direction": null
    },
    {
      "code": "C01",
      "x": 218,
      "y": 1960,
      "text": "C01 入口左角",
      "direction": [
        36,
        -26
      ]
    },
    {
      "code": "C02",
      "x": 1036,
      "y": 1960,
      "text": "C02 入口右角",
      "direction": [
        -36,
        -26
      ]
    },
    {
      "code": "C03",
      "x": 273,
      "y": 68,
      "text": "C03 收银台后方",
      "direction": [
        -43,
        48
      ]
    }
  ],
  "scale": {
    "x": 254.73684210526318,
    "y": 268
  },
  "roomHeight": 3.3,
  "footprint": [
    [
      90,
      -484
    ],
    [
      1058,
      -484
    ],
    [
      1058,
      1982
    ],
    [
      196,
      1982
    ],
    [
      196,
      1779
    ],
    [
      90,
      1779
    ]
  ],
  "storefront": {
    "x": 196,
    "y": 1982,
    "w": 862,
    "d": 214
  },
  "rearBoundary": 52,
  "partitionThickness": 9,
  "cabinets": {
    "base": 0.7,
    "upper": 1.45,
    "openDisplay": 0.4
  },
  "island": {
    "outline": [
      [
        60,
        0
      ],
      [
        215,
        0
      ],
      [
        287,
        50
      ],
      [
        287,
        555
      ],
      [
        215,
        610
      ],
      [
        60,
        610
      ],
      [
        0,
        555
      ],
      [
        0,
        50
      ]
    ],
    "referenceSize": [
      287,
      610
    ],
    "tiers": [
      [
        0.7,
        1
      ],
      [
        0.3,
        0.9
      ],
      [
        0.3,
        0.8
      ]
    ]
  },
  "tracks": {
    "xs": [
      415,
      733
    ],
    "start": -399,
    "length": 2310,
    "firstLamp": -279,
    "pitch": 230,
    "count": 10,
    "drop": 0.3
  },
  "signSize": {
    "width": 0.5,
    "height": 0.2,
    "drop": 0.7
  },
  "signs": [
    [
      "酱板鸭",
      282,
      1840,
      -0.1
    ],
    [
      "腊肉",
      968,
      1620,
      0.12
    ],
    [
      "米酒糕点",
      492,
      1395,
      0.08
    ],
    [
      "辣椒酱",
      915,
      1175,
      -0.16
    ],
    [
      "湖南小吃",
      214,
      694,
      0.17
    ],
    [
      "包装特产",
      772,
      801,
      -0.11
    ],
    [
      "果酒礼盒",
      965,
      227,
      0.14
    ]
  ]
};
storeData.fixtures = storeData.fixtures.map(item => resolveFixture(item, storeData.scale));
const fixture = id => storeData.fixtures.find(item => item.id === id);
const fixtureOutline = item => {
  const {x,y,w,d} = item;
  if (item.id !== '08') return [[x,y],[x+w,y],[x+w,y+d],[x,y+d]];
  const [referenceWidth,referenceDepth] = storeData.island.referenceSize;
  return storeData.island.outline.map(([dx,dy])=>[x+dx*w/referenceWidth,y+dy*d/referenceDepth]);
};
const islandTierOutline = (item,scale) => {
  const centerX = item.x+item.w/2, centerY = item.y+item.d/2;
  return fixtureOutline(item).map(([x,y])=>[centerX+(x-centerX)*scale,centerY+(y-centerY)*scale]);
};
