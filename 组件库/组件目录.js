// 由 export_catalog.py 从 SQLite 导出。
const componentCatalog = [
  {
    "id": "changsha-wall-display",
    "name": "长沙主题墙面",
    "category": "墙面装饰",
    "kind": "changsha-wall",
    "width_m": 0.1,
    "depth_m": 1.83,
    "height_m": 1.34,
    "tray_rows": 0,
    "style": {}
  },
  {
    "id": "side-table",
    "name": "单柱小桌",
    "category": "家具",
    "kind": "table",
    "width_m": 0.38,
    "depth_m": 0.54,
    "height_m": 0.695,
    "tray_rows": 0,
    "style": {}
  },
  {
    "id": "wall-bench",
    "name": "靠墙长椅",
    "category": "家具",
    "kind": "bench",
    "width_m": 0.29,
    "depth_m": 2.0,
    "height_m": 0.46,
    "tray_rows": 0,
    "style": {}
  },
  {
    "id": "tabletop-vacuum",
    "name": "台式真空机",
    "category": "设备",
    "kind": "vacuum",
    "width_m": 0.38,
    "depth_m": 0.4,
    "height_m": 1.12,
    "tray_rows": 0,
    "style": {}
  },
  {
    "id": "duck-cooler",
    "name": "玻璃展示冷柜",
    "category": "设备",
    "kind": "cooler",
    "width_m": 1.5,
    "depth_m": 0.8,
    "height_m": 0.88,
    "tray_rows": 0,
    "style": {}
  },
  {
    "id": "floor-sealer",
    "name": "落地式封罐机",
    "category": "设备",
    "kind": "sealer",
    "width_m": 0.4,
    "depth_m": 0.4,
    "height_m": 1.29,
    "tray_rows": 0,
    "style": {}
  },
  {
    "id": "machine-stand",
    "name": "设备底台",
    "category": "设备",
    "kind": "platform",
    "width_m": 0.38,
    "depth_m": 0.4,
    "height_m": 0.84,
    "tray_rows": 0,
    "style": {}
  },
  {
    "id": "tiered-island",
    "name": "三层八边形环岛",
    "category": "陈列",
    "kind": "tiered-island",
    "width_m": 1.13,
    "depth_m": 2.28,
    "height_m": 1.3,
    "tray_rows": 0,
    "style": {}
  },
  {
    "id": "upper-display",
    "name": "双列展示上柜",
    "category": "陈列",
    "kind": "upper",
    "width_m": 0.19,
    "depth_m": 1.28,
    "height_m": 1.45,
    "tray_rows": 0,
    "style": {}
  },
  {
    "id": "double-sided-cabinet",
    "name": "双面带门展示柜",
    "category": "陈列",
    "kind": "double-sided",
    "width_m": 0.8,
    "depth_m": 1.72,
    "height_m": 0.7,
    "tray_rows": 4,
    "style": {}
  },
  {
    "id": "drip-tray",
    "name": "挂架接油槽",
    "category": "陈列",
    "kind": "drip-tray",
    "width_m": 0.1,
    "depth_m": 1.59,
    "height_m": 0.06,
    "tray_rows": 0,
    "style": {}
  },
  {
    "id": "slanted-display",
    "name": "斜层展示组合柜",
    "category": "陈列",
    "kind": "slanted-display",
    "width_m": 0.4,
    "depth_m": 1.52,
    "height_m": 2.15,
    "tray_rows": 0,
    "style": {}
  },
  {
    "id": "wall-base",
    "name": "沿墙带门底柜",
    "category": "陈列",
    "kind": "wall-base",
    "width_m": 0.8,
    "depth_m": 1.31,
    "height_m": 0.7,
    "tray_rows": 4,
    "style": {}
  },
  {
    "id": "wall-display",
    "name": "直层展示组合柜",
    "category": "陈列",
    "kind": "wall-display",
    "width_m": 0.25,
    "depth_m": 1.81,
    "height_m": 2.15,
    "tray_rows": 0,
    "style": {}
  },
  {
    "id": "cured-meat-rack",
    "name": "腊肉挂架",
    "category": "陈列",
    "kind": "rack",
    "width_m": 0.24,
    "depth_m": 1.76,
    "height_m": 2.15,
    "tray_rows": 0,
    "style": {}
  }
];
const componentUsage = {
  "duck-cooler": {
    "长沙黄兴广场沃尔玛侧街店": [
      "02 酱板鸭冷柜"
    ]
  },
  "tabletop-vacuum": {
    "长沙黄兴广场沃尔玛侧街店": [
      "03 台式真空机"
    ]
  },
  "side-table": {
    "长沙黄兴广场沃尔玛侧街店": [
      "03 可移动小桌",
      "长椅小桌 1",
      "长椅小桌 2",
      "长椅小桌 3"
    ]
  },
  "cured-meat-rack": {
    "长沙黄兴广场沃尔玛侧街店": [
      "04 挂腊肉架"
    ]
  },
  "drip-tray": {
    "长沙黄兴广场沃尔玛侧街店": [
      "04 接油槽"
    ]
  },
  "wall-base": {
    "长沙黄兴广场沃尔玛侧街店": [
      "05 辣椒酱柜",
      "06 包装特产柜"
    ]
  },
  "upper-display": {
    "长沙黄兴广场沃尔玛侧街店": [
      "05A 上层贴墙浅柜",
      "06A 上层贴墙浅柜"
    ]
  },
  "floor-sealer": {
    "长沙黄兴广场沃尔玛侧街店": [
      "落地式封罐机"
    ]
  },
  "double-sided-cabinet": {
    "长沙黄兴广场沃尔玛侧街店": [
      "07 米酒与糕点柜"
    ]
  },
  "tiered-island": {
    "长沙黄兴广场沃尔玛侧街店": [
      "08 三层八边形环岛"
    ]
  },
  "slanted-display": {
    "长沙黄兴广场沃尔玛侧街店": [
      "09A 小吃斜柜"
    ]
  },
  "wall-display": {
    "长沙黄兴广场沃尔玛侧街店": [
      "09B 包装酱板鸭柜",
      "09C 包装辣酱柜",
      "12 店尾商品架"
    ]
  },
  "machine-stand": {
    "长沙黄兴广场沃尔玛侧街店": [
      "10 收银打包台"
    ]
  },
  "wall-bench": {
    "长沙黄兴广场沃尔玛侧街店": [
      "11 靠墙长椅"
    ]
  },
  "changsha-wall-display": {
    "长沙黄兴广场沃尔玛侧街店": [
      "小仓库长沙主题墙"
    ]
  }
};
