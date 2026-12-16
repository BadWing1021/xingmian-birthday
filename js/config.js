// js/config.js — 所有可配置项的单一入口
// 想换名字、蜡烛数量、数值，只改这个文件即可，全站自动同步。
window.DG = window.DG || {};

DG.CONFIG = {
  // ===== 人物与文案 =====
  recipientName: "小明",
  senderName: "轩桑",
  recipientPronoun: "她",
  siteTitle: "星眠之境",
  siteSubtitle: "给{{name}}的一封生日邀请函",
  worldName: "星眠之境",
  bossName: "遗忘之王·灰霾",
  cakeName: "神之生日蛋糕",
  candleCount: 5,
  year: new Date().getFullYear(),

  // ===== 画面 =====
  virtualWidth: 480,
  virtualHeight: 270,
  groundY: 224,
  pixelScaleMax: 4,

  // ===== 玩家 =====
  player: {
    maxHp: 120,
    speed: 145,
    accelGround: 1100,
    accelAir: 800,
    friction: 1600,
    jumpSpeed: 370,
    maxJumps: 2,
    doubleJumpSpeed: 330,
    wingTime: 2.0,
    wingStarThreshold: 40,
    gravity: 1400,
    maxFallSpeed: 520,
    coyoteTime: 0.1,
    jumpBuffer: 0.12,
    attackDamage: 12,
    attackCooldown: 0.4,
    attackActive: 0.12,
    attackW: 30,
    attackH: 24,
    comboWindow: 1.2,
    finisherDamage: 18,
    finisherH: 34,
    guardianWaveDamage: 6,
    invulnAfterHit: 1.2,
    hurtKnockbackX: 130,
    hurtKnockbackY: 90,
    contactCooldown: 1.0,
    starMagnet: 62
  },

  // ===== 同伴（轩桑的化身） =====
  companion: {
    followDistance: 36,
    followLerp: 8,
    teleportDistance: 200,
    attackRange: 170,
    fireInterval: 0.5,
    projectileDamage: 10,
    projectileSpeed: 300,
    projectileTurnRate: 2.0,
    guardian: {
      fireInterval: 0.3,
      projectileDamage: 16,
      healPerSecond: 1.5,
      healRadius: 90,
      auraRadius: 90
    }
  },

  // ===== 神圣之剑 =====
  sword: {
    damage: 17,
    reach: 42,
    finisherDamage: 26,
    waveDamage: 7,
    finisherWave: 10,
    cooldown: 0.42
  },

  // ===== 共鸣合击 =====
  resonance: {
    max: 100,
    playerHit: 6,
    finisherHit: 9,
    companionHit: 1.5,
    flowerGain: 12,
    damageEnemy: 45,
    damageBoss: 90,
    heal: 20
  },
  flowerHeal: 4,

  // ===== 敌人 =====
  enemies: {
    slime:  { hp: 30,  contactDamage: 8,  dropStars: [1, 2] },
    moth:   { hp: 24,  contactDamage: 10, dropStars: [1, 1] },
    puff:   { hp: 48,  contactDamage: 8,  projectileDamage: 8, dropStars: [2, 2] },
    elite:  { hp: 110, contactDamage: 12, attackDamage: 16, dropStars: [3, 3] },
    guard:  { hp: 560, contactDamage: 12, attackDamage: 16, dropStars: [6, 8] }
  },

  // ===== Boss =====
  boss: {
    maxHp: 1700,
    contactDamage: 17,
    projectileDamage: 11,
    rainDamage: 11,
    slamWaveDamage: 13,
    phase2At: 0.65,
    phase3At: 0.30,
    maxProjectiles: 18,
    stage2Hp: 2100,
    finalBlowHp: 140,
    maxProjectiles2: 30
  },

  // ===== 其他 =====
  revive: {
    slowMoScale: 0.25,
    slowMoTime: 0.6,
    invulnAfterRevive: 2.5
  },
  starHeal: 6,
  maxParticles: 200,
  debug: false
};

// 全局色板（CSS 变量之外的 Canvas 用色）
DG.COLORS = {
  night:  "#0b1026",
  deep:   "#1b2450",
  dream:  "#4b3f8f",
  shadow: "#241a3a",
  moon:   "#f6f1e7",
  star:   "#ffe9a3",
  gold:   "#ffc857",
  mint:   "#8fe3d0",
  rose:   "#ff9fb1",
  moss:   "#6fbf73",
  danger: "#ff6b6b"
};

// 全部界面文案（Copy Deck），方便统一修改
DG.COPY = {
  titleEyebrow: "一封来自梦境的邀请函",
  titleMain: "星眠之境",
  titleSub: "给{{name}}的生日特别篇",
  titleBtn: "拆开邀请函",
  titleFoot: "建议戴上耳机，关掉灯 · 全程约 10 分钟",
  titleReturning: "你又回到这里了。蛋糕还热着。",

  letterTo: "{{name}}：",
  letterLines: [
    "今天是你的生日，生日快乐。",
    "你的朋友{{sender}}，想邀请你进入梦境世界，为你庆祝这一天。",
    "那里有一片会发光的森林，和一个总想让人忘记生日的家伙。"
  ],
  letterAsk: "你愿意来吗？",
  choiceA: "直接看结局",
  choiceASub: "先听我把这个故事讲完",
  choiceB: "一起进入梦境世界",
  choiceBSub: "这一次，我们并肩走一趟",
  letterFoot: "随时可以回头，梦境不会关门。",

  storyTitle: "那个梦的完整版",
  storySub: "如果你只想听故事，这里是全部。",
  storyEnd: "—— 完 ——",
  storyCard: "这段路，我替你先讲了一遍。真正的梦，要不要一起走一趟？",
  storyToGame: "一起进入梦境",
  storyEnding: "查看生日祝福",
  storyHome: "回到开头",

  endingEyebrow: "梦境第 0 号档案 · 结局",
  endingTitle: "{{name}}，生日快乐！",
  endingSub: "神之生日蛋糕，已签收。",
  blowTip: "闭上眼睛，许个愿，然后吹灭蜡烛。",
  blowBtn: "呼——",
  letterTitle: "致{{name}}：",
  letterLines2: [
    "生日快乐呀。",
    "这个梦我其实也算真正发生过哦——一座会发光的岛，一片记得愿望的森林，还有一个永远跟在你身后的我。",
    "现实里的我不一定每次都能及时出现，但在梦里可以。",
    "新的一岁，去吃想吃的蛋糕，去做想做的事。累了就停下来休息一下。",
    "有空也可以找轩某聊聊天嘿",
    "马上新年了,祝你新的一年也能快快乐乐,万事顺心,........",
    "福如东海寿比南山!!(好像祝福老了[手动滑稽])",
    "生日快乐啦啦啦"
  ],
  letterSign: "—— {{sender}}",
  statStars: "你收集了 {n} 颗星光，它们都记得你的愿望。",
  statFlowers: "你带回了 {n} 朵梦境花，它们还记得你的笑声。",
  statDeaths0: "这一次，你一次都没有跌倒。",
  statDeaths1: "你跌倒了 1 次，我接住了你 1 次。",
  statDeathsN: "你跌倒了 {n} 次，我接住了你 {n} 次。",
  replay: "再走一遍梦境",
  reread: "重读文字版",
  home: "回到第一页",
  endingFoot: "用整个梦做成的礼物 · {{sender}} 献给 {{name}} · {{year}}",

  pauseTitle: "梦里也可以歇一会儿",
  pauseResume: "继续",
  pauseMute: "静音",
  pauseUnmute: "取消静音",
  pauseQuit: "回到第一页",
  pauseConfirm: "确认离开梦境？本局进度不会保存。",
  pauseQuitConfirm: "确认离开",

  hintKeys: "← → 移动　空格 跳跃（二段跳）　J 攻击　L 共鸣合击",
  hintTouch: "左边走，右边跳/攻击；金色「合」是共鸣合击"
};

// 运行时调试开关：?debug=1
(function () {
  try {
    var m = /[?&]debug=1/.test(location.search);
    if (m) DG.CONFIG.debug = true;
  } catch (e) {}
})();
