// js/levels.js — 三个区域 + Boss 场，全部手工摆放
DG.LEVELS = [
  {
    id: "meadow",
    name: "月光草甸",
    subtitle: "梦开始的地方",
    theme: "meadow",
    width: 1600,
    playerStart: { x: 56, y: 200 },
    platforms: [
      { x: 0, y: 224, w: 1600, h: 46, solid: true },
      { x: 260, y: 184, w: 72, h: 12, oneWay: true },
      { x: 420, y: 152, w: 64, h: 12, oneWay: true },
      { x: 560, y: 184, w: 88, h: 12, oneWay: true },
      { x: 760, y: 176, w: 64, h: 12, oneWay: true },
      { x: 920, y: 152, w: 72, h: 12, oneWay: true },
      { x: 1080, y: 184, w: 96, h: 12, oneWay: true },
      { x: 1280, y: 168, w: 64, h: 12, oneWay: true },
      { x: 1400, y: 184, w: 80, h: 12, oneWay: true }
    ],
    enemies: [
      { type: "slime", x: 430, y: 210 },
      { type: "slime", x: 790, y: 210 },
      { type: "moth", x: 990, y: 148 },
      { type: "slime", x: 1330, y: 210 }
    ],
    stars: [
      { x: 300, y: 168 }, { x: 600, y: 164 }, { x: 980, y: 130 },
      { x: 1240, y: 150 }, { x: 1450, y: 164 }
    ],
    flowers: [
      { x: 296, y: 172, line: "F01" },
      { x: 1248, y: 158, line: "F02" }
    ]
  },
  {
    id: "forest",
    name: "星屑森林",
    subtitle: "这里的光记得愿望",
    theme: "forest",
    width: 2200,
    playerStart: { x: 56, y: 200 },
    platforms: [
      { x: 0, y: 224, w: 2200, h: 46, solid: true },
      { x: 240, y: 184, w: 80, h: 12, oneWay: true },
      { x: 400, y: 152, w: 64, h: 12, oneWay: true },
      { x: 540, y: 184, w: 96, h: 12, oneWay: true },
      { x: 700, y: 160, w: 72, h: 12, oneWay: true },
      { x: 860, y: 184, w: 72, h: 12, oneWay: true },
      { x: 1000, y: 152, w: 88, h: 12, oneWay: true },
      { x: 1180, y: 184, w: 64, h: 12, oneWay: true },
      { x: 1320, y: 160, w: 80, h: 12, oneWay: true },
      { x: 1500, y: 184, w: 96, h: 12, oneWay: true },
      { x: 1680, y: 152, w: 72, h: 12, oneWay: true },
      { x: 1830, y: 184, w: 88, h: 12, oneWay: true },
      { x: 1980, y: 168, w: 64, h: 12, oneWay: true }
    ],
    enemies: [
      { type: "slime", x: 330, y: 210 },
      { type: "moth", x: 620, y: 138 },
      { type: "puff", x: 780, y: 128 },
      { type: "slime", x: 980, y: 210 },
      { type: "moth", x: 1210, y: 140 },
      { type: "slime", x: 1400, y: 210 },
      { type: "puff", x: 1600, y: 118 },
      { type: "moth", x: 1800, y: 150 },
      { type: "slime", x: 1980, y: 210 }
    ],
    stars: [
      { x: 280, y: 168 }, { x: 620, y: 160 }, { x: 900, y: 140 },
      { x: 1100, y: 164 }, { x: 1420, y: 140 }, { x: 1700, y: 164 },
      { x: 1900, y: 140 }, { x: 2060, y: 164 }
    ],
    flowers: [
      { x: 700, y: 150, line: "F03" },
      { x: 1500, y: 172, line: "F04" }
    ]
  },
  {
    id: "guard",
    name: "灰霾之门前",
    subtitle: "它守着通往云端的路",
    theme: "forest",
    width: 480,
    isArena: true,
    playerStart: { x: 56, y: 200 },
    platforms: [
      { x: 0, y: 224, w: 480, h: 46, solid: true },
      { x: 132, y: 176, w: 64, h: 12, oneWay: true },
      { x: 296, y: 160, w: 64, h: 12, oneWay: true }
    ],
    enemies: [
      { type: "guard", x: 356, y: 140 }
    ],
    stars: [],
    flowers: []
  },
  {
    id: "cloud",
    name: "云上阶梯",
    subtitle: "沿着光往上走",
    theme: "cloud",
    width: 2100,
    playerStart: { x: 56, y: 200 },
    platforms: [
      { x: 0, y: 224, w: 2100, h: 46, solid: true },
      { x: 220, y: 184, w: 88, h: 12, oneWay: true },
      { x: 380, y: 152, w: 72, h: 12, oneWay: true },
      { x: 520, y: 184, w: 80, h: 12, oneWay: true },
      { x: 660, y: 152, w: 88, h: 12, oneWay: true },
      { x: 820, y: 120, w: 64, h: 12, oneWay: true },
      { x: 960, y: 152, w: 80, h: 12, oneWay: true },
      { x: 1120, y: 184, w: 96, h: 12, oneWay: true },
      { x: 1280, y: 152, w: 72, h: 12, oneWay: true },
      { x: 1420, y: 120, w: 88, h: 12, oneWay: true },
      { x: 1580, y: 152, w: 72, h: 12, oneWay: true },
      { x: 1720, y: 184, w: 96, h: 12, oneWay: true },
      { x: 1880, y: 152, w: 80, h: 12, oneWay: true }
    ],
    enemies: [
      { type: "moth", x: 420, y: 130 },
      { type: "moth", x: 700, y: 120 },
      { type: "puff", x: 880, y: 96 },
      { type: "moth", x: 1180, y: 140 },
      { type: "puff", x: 1480, y: 92 },
      { type: "elite", x: 1960, y: 198 }
    ],
    stars: [
      { x: 300, y: 168 }, { x: 560, y: 140 }, { x: 860, y: 96 },
      { x: 1040, y: 140 }, { x: 1340, y: 140 }, { x: 1500, y: 100 },
      { x: 1780, y: 164 }, { x: 1920, y: 140 }
    ],
    flowers: [
      { x: 380, y: 146, line: "F05" },
      { x: 1720, y: 172, line: "F06" }
    ]
  },
  {
    id: "throne",
    name: "遗忘王座",
    subtitle: "最后一扇门",
    theme: "throne",
    width: 480,
    isBoss: true,
    playerStart: { x: 64, y: 200 },
    platforms: [
      { x: 0, y: 224, w: 480, h: 46, solid: true }
    ],
    enemies: [],
    stars: [],
    bossSpawn: { x: 344, y: 116 }
  }
];

DG.LEVELS.forEach(function (lv) {
  lv.gate = { x: lv.width - 46, y: 224 };
});

DG.TOTAL_FLOWERS = DG.LEVELS.reduce(function (sum, lv) {
  return sum + (lv.flowers ? lv.flowers.length : 0);
}, 0);
