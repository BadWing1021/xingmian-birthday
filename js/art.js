// js/art.js — 像素矩阵、精灵绘制、HUD 图标、Boss 与蛋糕的程序化像素画
DG.Art = (function () {
  var defs = {};       // name -> { palette, frames(rows), keyNames, built }
  var built = {};      // name -> { w, h, frames:[canvas], sil:[canvas] }
  var cakeBase = null; // 96x96 静态蛋糕
  var bossFrames = null;

  // ---------- 像素矩阵工具 ----------
  function rows(list) { return list; }

  function define(name, def) {
    defs[name] = def;
  }

  function makeCanvas(w, h) {
    var cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    return cv;
  }

  function buildSprite(rowsArr, palette) {
    var h = rowsArr.length;
    var w = 0, y, x;
    for (y = 0; y < h; y++) w = Math.max(w, rowsArr[y].length);
    var cv = makeCanvas(w, h), c = cv.getContext("2d");
    var sil = makeCanvas(w, h), sc = sil.getContext("2d");
    sc.fillStyle = "#ffffff";
    for (y = 0; y < h; y++) {
      var row = rowsArr[y];
      for (x = 0; x < row.length; x++) {
        var col = palette[row.charAt(x)];
        if (!col) continue;
        c.fillStyle = col;
        c.fillRect(x, y, 1, 1);
        sc.fillRect(x, y, 1, 1);
      }
    }
    return { w: w, h: h, canvas: cv, sil: sil };
  }

  var PAL = {
    player: {
      ".": null, "o": "#241a3a",
      "h": "#4c2b3f", "H": "#6b3d55", "s": "#ffe9a3",
      "w": "#f6f1e7", "W": "#e2c6ad", "e": "#241a3a", "r": "#ff9fb1",
      "y": "#ffc857", "Y": "#ffe9a3",
      "m": "#8fe3d0", "M": "#5fb9a8",
      "b": "#2b3a6b", "t": "#6b4a33", "T": "#8a6446"
    },
    companion: {
      ".": null, "o": "#241a3a",
      "h": "#2b3560", "H": "#46538c",
      "w": "#f6f1e7", "W": "#e2c6ad", "e": "#241a3a",
      "c": "#1b2450", "C": "#2c3a78", "y": "#ffc857", "Y": "#ffe9a3",
      "b": "#241a3a", "S": "#ffe9a3", "s": "#8a6b3f"
    },
    slime: {
      ".": null, "o": "#241a3a",
      "m": "#6fbf73", "M": "#4f9a58", "w": "#f6f1e7", "e": "#241a3a",
      "g": "#a8e6a0"
    },
    moth: {
      ".": null, "o": "#241a3a",
      "p": "#4b3f8f", "P": "#6a5bb5", "w": "#ffe9a3", "e": "#241a3a"
    },
    puff: {
      ".": null, "o": "#241a3a",
      "p": "#3a3166", "P": "#4b3f8f", "w": "#ffe9a3", "e": "#241a3a"
    },
    elite: {
      ".": null, "o": "#241a3a",
      "g": "#5b5f80", "G": "#7a7fa3", "D": "#3a3d5c",
      "w": "#f6f1e7", "e": "#ff9fb1", "y": "#ffc857", "r": "#ff6b6b"
    },
    heart: { ".": null, "o": "#241a3a", "r": "#ff6b6b", "R": "#ff9fb1" },
    star: { ".": null, "o": "#241a3a", "y": "#ffe9a3", "o2": "#ffc857" },
    shield: { ".": null, "o": "#241a3a", "g": "#ffc857", "G": "#ffe9a3" },
    flower: { ".": null, "o": "#241a3a", "r": "#ff9fb1", "R": "#ffc3cd", "y": "#ffc857", "m": "#8fe3d0" },
    guard: { ".": null, "o": "#241a3a", "g": "#3f3f4f", "G": "#5f5f72", "D": "#2a2a35", "w": "#f6f1e7", "e": "#ffd76b", "y": "#ffc857", "r": "#ff9fb1" },
    sword: { ".": null, "o": "#241a3a", "y": "#ffc857", "w": "#fff6d8" },
    wing: { ".": null, "m": "#8fe3d0", "M": "#c4f5e9" },
    swordIcon: { ".": null, "o": "#241a3a", "y": "#ffc857", "w": "#fff6d8" }
  };

  // ---------- 玩家（16x24） ----------
  var P_HEAD = [
    "................",
    "................",
    ".....oooooo.....",
    "....ohhhhhho....",
    "...ohhhhhhhho...",
    "...ohswwwwHho...",
    "...ohswwwwHho...",
    "...ohwwwwwwho...",
    "...owwewwewwo...",
    "...owwwwwwwwo...",
    "....owwwwwwo....",
    ".....oyyyyo....."
  ];
  var P_TORSO = [
    "..ommyyyyyymmo..",
    "..ommyyyyyymmo..",
    "..ommmmmmmmmmo..",
    "..owmmmmmmmmwo..",
    "...ommmmmmmmo..."
  ];
  // 腿：7 行
  var L_STAND = [
    "...obbbbbbbbo...",
    "...obbbbbbbbo...",
    "...obbboobbbo...",
    "...ommmoommmo...",
    "...ommmoommmo...",
    "..ottttootttto..",
    "..ooooo..ooooo.."
  ];
  var L_RUN1 = [
    "...obbbbbbbbo...",
    "...obbbbbbbbo...",
    "..obbbo..obbbo..",
    "..ommmo..ommmo..",
    ".ommmo....ommmo.",
    ".ottto....ottto.",
    ".ooooo....ooooo."
  ];
  var L_RUN2 = [
    "...obbbbbbbbo...",
    "...obbbbbbbbo...",
    "...obbboobbbo...",
    "...ommooommoo...",
    "..ommmo.ommmo...",
    "..ottto.ottto...",
    "..ooooo.ooooo..."
  ];
  var L_JUMP = [
    "...obbbbbbbbo...",
    "...obbbbbbbbo...",
    "...obbboobbbo...",
    "..ommmooommmo...",
    "..ottto..ottto..",
    "..ooooo..ooooo..",
    "................"
  ];
  var L_FALL = [
    "...obbbbbbbbo...",
    "...obbbbbbbbo...",
    "...obbboobbbo...",
    "..ommmo..ommmo..",
    "..ottto..ottto..",
    "...oooo..oooo...",
    "................"
  ];

  function P(legs) { return P_HEAD.concat(P_TORSO, legs); }

  var P_DEAD = [
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    ".....oooooo.....",
    "....ohhhhhho....",
    "...ohhhhhhhho...",
    "...ohwwwwwwho...",
    "...owwwwwwwwo...",
    "....owwwwwwo....",
    "..ommyyyyyymmo..",
    ".ommmmmmmmmmmmo.",
    ".owmmmmmmmmmmwo.",
    ".ommmmmmmmmmmmo.",
    "..obbbbbbbbbbo..",
    "..obbbbbbbbbbo..",
    "..owwo...owwo...",
    "..owwo...owwo...",
    ".ottto...ottto..",
    ".ooooo...ooooo..",
    "................",
    "................"
  ];

  // ---------- 同伴（16x24） ----------
  var C_HEAD = [
    "................",
    "................",
    ".....oooooo.....",
    "....ohhhhhho....",
    "...ohhhhhhhho...",
    "...ohhhhhhhHo...",
    "...ohwwwwwwho...",
    "...owwewwewwo...",
    "...owwwwwwwwo...",
    "....owwwwwwo....",
    ".....oyyyyo.....",
    "....occccco....."
  ];
  var C_TORSO = [
    "...occyyyycco...",
    "..occcyyycccco..",
    "..occcccccccco..",
    "..owccccccccwo..",
    "...occcccccco...",
    "...occcccccco...",
    "...occcccccco...",
    "..occcccccccco..",
    "..occcooccccco..",
    "..occco..occco..",
    "..obbo....obbo..",
    "..oooo....oooo.."
  ];
  function C(extra) { return C_HEAD.concat(C_TORSO); }

  // ---------- 史莱姆（16x16） ----------
  var S_IDLE = [
    "................",
    "................",
    "................",
    ".....oooooo.....",
    "....ommmmmmo....",
    "...ommmmmmmmo...",
    "..ommmwmmwmmmo..",
    "..ommwwmmwwmmo..",
    "..ommmmmmmmmmo..",
    "..ommmmmmmmmmo..",
    "..ommmmmmmmmmo..",
    "..ommmmmmmmmmo..",
    "...ommmmmmmmo...",
    "....ommmmmmo....",
    ".....oooooo.....",
    "................"
  ];
  var S_SQUASH = [
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "....oooooooo....",
    "...ommmmmmmmo...",
    "..ommmwmmwmmmo..",
    "..ommwwmmwwmmo..",
    "..ommmmmmmmmmo..",
    "..ommmmmmmmmmo..",
    ".ommmmmmmmmmmmo.",
    ".ommmmmmmmmmmmo.",
    "..oooooooooooo..",
    "................"
  ];
  var S_JUMP = [
    "................",
    "................",
    ".....oooooo.....",
    "....ommmmmmo....",
    "...ommmmmmmmo...",
    "..ommmwmmwmmmo..",
    "..ommwwmmwwmmo..",
    "..ommmmmmmmmmo..",
    "..ommmmmmmmmmo..",
    "...ommmmmmmmo...",
    "....ommmmmmo....",
    "....ommmmmmo....",
    ".....ommmmo.....",
    ".....ommmmo.....",
    "......oooo......",
    "................"
  ];
  var S_HURT = S_SQUASH;

  // ---------- 梦魇蛾（20x14） ----------
  var M_FLY0 = [
    "....................",
    "..ooo..........ooo..",
    ".opppo........opppo.",
    "opppppo..oo..opppppo",
    "oppppPo.oppo.opppppo",
    ".oppppo.owwo.oppppo.",
    "..oppp.owwwwo.pppo..",
    "...oo..owwwwo..oo...",
    ".......owwwwo.......",
    "........owwo........",
    ".........oo.........",
    "....................",
    "....................",
    "...................."
  ];
  var M_FLY1 = [
    "....................",
    "....................",
    ".ooo..........ooo...",
    "opppo........opppo..",
    "opppppo..oo..opppppo",
    ".opppppo.oppo.oppppo",
    "..oppppoowwo.opppppo",
    "...ooooowwwwooooo...",
    ".......owwwwo.......",
    "........owwo........",
    ".........oo.........",
    "....................",
    "....................",
    "...................."
  ];

  // ---------- 影子团子（20x20） ----------
  var F_IDLE = [
    "....................",
    "....................",
    ".......oooo.........",
    ".....ooPPPPoo.......",
    "....oPPPPPPPPo......",
    "...oPPPPPPPPPPo.....",
    "...oPPwwPPwwPPo.....",
    "...oPPwwPPwwPPo.....",
    "...oPPPPPPPPPPo.....",
    "...oPPPPPPPPPPo.....",
    "...oPPPpPPpPPPo.....",
    "....oPPPPPPPPo......",
    ".....oPPPPPPo.......",
    "......oPPPPo........",
    "......ooPPoo........",
    ".......oooo.........",
    "....................",
    "....................",
    "....................",
    "...................."
  ];
  var F_FIRE = [
    "....................",
    "....................",
    ".......oooo.........",
    ".....ooPPPPoo.......",
    "....oPPPPPPPPo......",
    "...oPPPPPPPPPPo.....",
    "...oPwwPPPPwwPo.....",
    "...oPwwPPPPwwPo.....",
    "...oPPPPPPPPPPo.....",
    "...oPPPPPPPPPPo.....",
    "...oPPwwPPwwPPo.....",
    "....oPPPPPPPPo......",
    ".....oPPPPPPo.......",
    "......oPPPPo........",
    "......ooPPoo........",
    ".......oooo.........",
    "....................",
    "....................",
    "....................",
    "...................."
  ];

  // ---------- 灰影侍从（24x28） ----------
  var E_IDLE = [
    "........................",
    "........oooooooo........",
    ".......oGGGGGGGGo.......",
    "......oGGGGGGGGGGo......",
    "......oGGwwwwwwGGo......",
    "......oGwwewwewwGo......",
    "......oGwwwwwwwwGo......",
    "......oGGwwwwwwGGo......",
    ".......oGGGGGGGGo.......",
    ".....oooGGGGGGooo.......",
    "....oGGGGGGGGGGGGo......",
    "...oGGGGGGGGGGGGGGo.....",
    "...oGGGGyGGGGyGGGGo.....",
    "...oGGGGGGGGGGGGGGo.....",
    "...oGGGGGGGGGGGGGGo.....",
    "...oGGGGGGGGGGGGGGo.....",
    "....oGGGGGGGGGGGGo......",
    ".....oGGGGGGGGGGo.......",
    ".....oGGGGGGGGGGo.......",
    ".....oGGGGooGGGGo.......",
    ".....oGGGo..oGGGo.......",
    ".....oGGGo..oGGGo.......",
    ".....oGGGo..oGGGo.......",
    "....oDDDDo..oDDDDo......",
    "....oDDDDo..oDDDDo......",
    "....oooooo..oooooo......",
    "........................",
    "........................"
  ];
  var E_WALK = [
    "........................",
    "........oooooooo........",
    ".......oGGGGGGGGo.......",
    "......oGGGGGGGGGGo......",
    "......oGGwwwwwwGGo......",
    "......oGwwewwewwGo......",
    "......oGwwwwwwwwGo......",
    "......oGGwwwwwwGGo......",
    ".......oGGGGGGGGo.......",
    ".....oooGGGGGGooo.......",
    "....oGGGGGGGGGGGGo......",
    "...oGGGGGGGGGGGGGGo.....",
    "...oGGGGyGGGGyGGGGo.....",
    "...oGGGGGGGGGGGGGGo.....",
    "...oGGGGGGGGGGGGGGo.....",
    "...oGGGGGGGGGGGGGGo.....",
    "....oGGGGGGGGGGGGo......",
    ".....oGGGGGGGGGGo.......",
    ".....oGGGGGGGGGGo.......",
    ".....oGGGGooGGGGo.......",
    ".....oGGGo..oGGGo.......",
    "....oGGGo....oGGGo......",
    "....oGGGo....oGGGo......",
    "...oDDDDo....oDDDDo.....",
    "...oDDDDo....oDDDDo.....",
    "...oooooo....oooooo.....",
    "........................",
    "........................"
  ];
  var E_WINDUP = [
    "........................",
    "........oooooooo........",
    ".......oGGGGGGGGo.......",
    "......oGGGGGGGGGGo......",
    "......oGGwwwwwwGGo......",
    "......oGwwewwewwGo......",
    "......oGwwwwwwwwGo......",
    "......oGGwwwwwwGGo......",
    ".......oGGGGGGGGo.......",
    "....ooooGGGGGGooo.......",
    "...oGGGGGGGGGGGGGo......",
    "..oGGGGGGGGGGGGGGGo.....",
    "..oGGGGyGGGGyGGGGGo.....",
    "..oGGGGGGGGGGGGGGGo.....",
    "..oGGGGGGGGGGGGGGGo.....",
    "..oGGGGGGGGGGGGGGGo.....",
    "...oGGGGGGGGGGGGGo......",
    "....oGGGGGGGGGGGo.......",
    ".....oGGGGGGGGGo........",
    ".....oGGGGooGGGGo.......",
    ".....oGGGo..oGGGo.......",
    ".....oGGGo..oGGGo.......",
    ".....oGGGo..oGGGo.......",
    "....oDDDDo..oDDDDo......",
    "....oDDDDo..oDDDDo......",
    "....oooooo..oooooo......",
    "........................",
    "........................"
  ];

  // ---------- 图标 ----------
  var HEART = [
    ".oo..oo.",
    "orwoorwo",
    "orroorro",
    "orrrrrro",
    ".orrrro.",
    "..orro..",
    "...oo...",
    "........"
  ];
  var STAR_ICON = [
    "...y....",
    "..yyy...",
    "yyyyyyy.",
    ".yyyyy..",
    "..yyy...",
    ".yy.yy..",
    ".y...y..",
    "........"
  ];
  var SHIELD_ICON = [
    ".gggggg.",
    "ggGGGGgg",
    "gGGGGGGg",
    "gGGGGGGg",
    ".gGGGGg.",
    "..gGGg..",
    "...gg...",
    "........"
  ];

  define("player", { palette: PAL.player, frames: [
    P(L_STAND), P(L_RUN1), P(L_RUN2), P(L_RUN1), P(L_RUN2),
    P(L_JUMP), P(L_FALL), P_DEAD
  ] });
  define("companion", { palette: PAL.companion, frames: [
    C(), C(), C()
  ] });
  define("slime", { palette: PAL.slime, frames: [S_IDLE, S_SQUASH, S_JUMP] });
  define("moth", { palette: PAL.moth, frames: [M_FLY0, M_FLY1] });
  define("puff", { palette: PAL.puff, frames: [F_IDLE, F_FIRE] });
  define("elite", { palette: PAL.elite, frames: [E_IDLE, E_WALK, E_WINDUP, E_WINDUP] });
  define("guard", { palette: PAL.guard, frames: [E_IDLE, E_WALK, E_WINDUP, E_WINDUP] });

  var SWORD = [
    "....o....",
    "...owo...",
    "...owo...",
    "...owo...",
    "...owo...",
    "...owo...",
    "...owo...",
    "...owo...",
    "..owywo..",
    "..owywo..",
    ".oyyyyyyo",
    "..oyyyo..",
    "...ooo...",
    "...oyo...",
    "...oyo...",
    "...ooo...",
    ".........",
    "........."
  ];
  define("sword", { palette: PAL.sword, frames: [SWORD] });

  var WING_ICON = [
    "........",
    ".m......",
    "mMm..m..",
    "mMMmMMm.",
    "mMMMMMm.",
    ".mMMMm..",
    "..mmm...",
    "........"
  ];
  var SWORD_ICON = [
    "...o....",
    "..oyo...",
    "..oyo...",
    "..oyo...",
    ".oyyyo..",
    "..oyo...",
    "..ooo...",
    "........"
  ];
  define("wingIcon", { palette: PAL.wing, frames: [WING_ICON] });
  define("swordIcon", { palette: PAL.swordIcon, frames: [SWORD_ICON] });
  define("heart", { palette: PAL.heart, frames: [HEART] });
  define("starIcon", { palette: PAL.star, frames: [STAR_ICON] });
  define("shieldIcon", { palette: PAL.shield, frames: [SHIELD_ICON] });

  // 梦境花（11x11，两帧轻颤）
  var FLOWER_A = [
    "...........",
    "....ooo....",
    "...orRro...",
    "..orrrrro..",
    ".orrrrrrro.",
    ".orryyrrro.",
    ".orryyrrro.",
    ".orrrrrrro.",
    "..orrrrro..",
    "...orRro...",
    "....ooo...."
  ];
  var FLOWER_B = [
    "...........",
    "....ooo....",
    "...orRro...",
    "..orrrrro..",
    ".orrrrrrro.",
    ".orryyyrro.",
    ".orryyyrro.",
    ".orrrrrrro.",
    "..orrrrro..",
    "...orRro...",
    "....ooo...."
  ];
  define("flower", { palette: PAL.flower, frames: [FLOWER_A, FLOWER_B] });

  // ---------- 构建 ----------
  function init() {
    for (var name in defs) {
      if (!defs.hasOwnProperty(name)) continue;
      var def = defs[name];
      var list = [], sil = [], maxW = 0, maxH = 0;
      for (var i = 0; i < def.frames.length; i++) {
        var b = buildSprite(def.frames[i], def.palette);
        list.push(b.canvas);
        sil.push(b.sil);
        maxW = Math.max(maxW, b.w);
        maxH = Math.max(maxH, b.h);
      }
      built[name] = { w: maxW, h: maxH, frames: list, sil: sil, count: list.length };
    }
    buildBossFrames();
    buildCakeBase();
  }

  function draw(ctx, name, x, y, opt) {
    var a = built[name];
    if (!a) return;
    opt = opt || {};
    var i = opt.frame || 0;
    if (i >= a.count) i = a.count - 1;
    var img = (opt.flash && a.sil[i]) ? a.sil[i] : a.frames[i];
    var bob = opt.bob || 0;
    var px = Math.round(x);
    var py = Math.round(y) + bob;
    var sc = opt.scale || 1;
    ctx.save();
    if (opt.alpha !== undefined) ctx.globalAlpha = opt.alpha;
    if (sc !== 1) {
      if (opt.flipX) {
        ctx.translate(px + a.w * sc, py);
        ctx.scale(-sc, sc);
      } else {
        ctx.translate(px, py);
        ctx.scale(sc, sc);
      }
      ctx.drawImage(img, 0, 0);
    } else if (opt.flipX) {
      ctx.translate(px + a.w, py);
      ctx.scale(-1, 1);
      ctx.drawImage(img, 0, 0);
    } else {
      ctx.drawImage(img, px, py);
    }
    ctx.restore();
  }

  function size(name) {
    var a = built[name];
    return a ? { w: a.w, h: a.h } : { w: 16, h: 16 };
  }

  function dataURL(name, frame) {
    var a = built[name];
    if (!a) return "";
    var cv = document.createElement("canvas");
    var scale = 4;
    cv.width = a.w * scale;
    cv.height = a.h * scale;
    var c = cv.getContext("2d");
    c.imageSmoothingEnabled = false;
    c.drawImage(a.frames[frame || 0], 0, 0, cv.width, cv.height);
    return cv.toDataURL();
  }

  // ---------- Boss：遗忘之王·灰霾（72x64，程序化） ----------
  function buildBossFrames() {
    var W = 72, H = 64;
    var frames = [];
    for (var f = 0; f < 3; f++) {
      var cv = makeCanvas(W, H), c = cv.getContext("2d");
      var dark = "#241a3a";
      var cloak = "#4a4a58";
      var cloakLight = "#5f5f70";
      var cloakDark = "#34343f";
      var hoodRim = "#2b2b36";
      var inner = "#14141b";
      var eye = f === 2 ? "#ffd76b" : "#c9a25c";
      var cx = W / 2;

      function rect(x, y, w, h, col) { c.fillStyle = col; c.fillRect(x, y, w, h); }

      // 斗篷轮廓：兜帽 → 肩 → 身体 → 破损下摆
      for (var y = 4; y < H; y++) {
        var half;
        if (y < 9) half = 4 + (y - 4) * 0.9;
        else if (y < 20) half = 8.5 + (y - 9) * 0.36;
        else if (y < 28) half = 12.5 + (y - 20) * 1.55;
        else if (y < 52) half = 24.5 - (y - 28) * 0.06;
        else half = 23 + (y - 52) * 0.75;
        var sway = Math.sin(y * 0.35 + f * 1.6) * (y > 30 ? 1.2 : 0.4);
        var x0 = Math.round(cx - half + sway);
        var x1 = Math.round(cx + half + sway);
        if (y > 57) {
          var cut = (y * 5 + Math.round(x0 / 3)) % 8;
          if (cut < 2) { x0 += 4; x1 -= 3; }
        }
        if (y < 6) { rect(x0, y, x1 - x0, 1, dark); continue; }
        for (var x = x0; x < x1; x++) {
          var t = (x - x0) / Math.max(1, x1 - x0);
          var col = cloak;
          if (t < 0.16) col = cloakLight;
          else if (t > 0.84) col = cloakDark;
          else if ((x * 3 + y * 2) % 29 === 0) col = cloakDark;
          rect(x, y, 1, 1, col);
        }
        rect(x0 - 1, y, 1, 1, dark);
        rect(x1, y, 1, 1, dark);
      }

      // 兜帽开口（椭圆帽檐 + 深色内里）
      for (var hy = 9; hy <= 25; hy++) {
        var k = (hy - 17) / 8.4;
        var hw = 9.6 * Math.sqrt(Math.max(0, 1 - k * k));
        rect(Math.round(cx - hw) - 1, hy, Math.round(hw * 2) + 2, 1, hoodRim);
      }
      for (var iy = 11; iy <= 23; iy++) {
        var kk = (iy - 17) / 6.6;
        var iw = 7.4 * Math.sqrt(Math.max(0, 1 - kk * kk));
        rect(Math.round(cx - iw), iy, Math.round(iw * 2), 1, inner);
      }
      rect(cx - 8, 21, 16, 2, "#1d1d26");

      // 两点昏黄的眼睛
      rect(cx - 7, 16, 4, 2, eye);
      rect(cx + 3, 16, 4, 2, eye);
      rect(cx - 6, 16, 1, 1, "#fff3c9");
      rect(cx + 4, 16, 1, 1, "#fff3c9");
      if (f === 2) {
        rect(cx - 9, 15, 1, 1, "#ffe9a3");
        rect(cx + 8, 15, 1, 1, "#ffe9a3");
      }

      // 钟表指针、纸条与缝线
      rect(cx + 11, 33, 1, 11, "#8d7a4b");
      rect(cx + 11, 33, 7, 1, "#8d7a4b");
      rect(cx + 11, 44, 4, 1, "#8d7a4b");
      rect(cx - 22, 44, 10, 7, "#d8cfa8");
      rect(cx - 22, 44, 10, 1, "#b7ad86");
      rect(cx - 24, 54, 12, 7, "#cfc49a");
      rect(cx - 24, 58, 12, 1, "#a89c72");
      for (var sx2 = cx - 18; sx2 < cx + 18; sx2 += 8) {
        rect(sx2, 32 + ((sx2 + 40) % 4), 2, 1, "#2c2c38");
      }
      rect(cx - 20, H - 3, 40, 1, "#5c5c6b");
      frames.push(cv);
    }
    bossFrames = frames;
  }

  function drawBoss(ctx, cx, y, opt) {
    if (!bossFrames) return;
    opt = opt || {};
    var f = opt.frame || 0;
    if (f > 2) f = 2;
    var img = bossFrames[f];
    var sc = opt.scale || 1;
    ctx.save();
    if (opt.alpha !== undefined) ctx.globalAlpha = opt.alpha;
    if (opt.flash) ctx.globalAlpha = (opt.alpha !== undefined ? opt.alpha : 1) * 0.85;
    if (sc !== 1) {
      ctx.translate(Math.round(cx), Math.round(y));
      ctx.scale(sc, sc);
      ctx.drawImage(img, -36, 0);
    } else {
      ctx.drawImage(img, Math.round(cx - 36), Math.round(y));
    }
    ctx.restore();
  }

  // ---------- 蛋糕（96x96） ----------
  function buildCakeBase() {
    var S = 96;
    cakeBase = makeCanvas(S, S);
    var c = cakeBase.getContext("2d");
    function rect(x, y, w, h, col) { c.fillStyle = col; c.fillRect(x, y, w, h); }
    var dark = "#241a3a";
    var cream = "#f6f1e7";
    var creamTop = "#fffdf6";
    var shade = "#e4d8ec";
    var pink = "#ff9fb1";
    var mint = "#8fe3d0";
    var gold = "#ffc857";

    // 盘子
    rect(6, 88, 84, 2, "#cbb8e8");
    rect(4, 90, 88, 2, "#a995cc");
    rect(4, 92, 88, 1, dark);
    rect(10, 87, 76, 1, "#e7dcf5");

    var tiers = [
      { x: 10, y: 62, w: 76, h: 25, ribbon: mint },
      { x: 20, y: 40, w: 56, h: 22, ribbon: pink },
      { x: 30, y: 18, w: 36, h: 22, ribbon: null }
    ];

    for (var i = 0; i < tiers.length; i++) {
      var t = tiers[i];
      // 主体
      rect(t.x, t.y, t.w, t.h, cream);
      rect(t.x + t.w - 5, t.y + 2, 4, t.h - 3, shade);
      rect(t.x, t.y, 1, t.h, dark);
      rect(t.x + t.w - 1, t.y, 1, t.h, dark);
      rect(t.x, t.y + t.h - 1, t.w, 1, dark);
      rect(t.x + 3, t.y + 8, 1, 5, "#ffffff");
      // 糖霜盖 + 下垂的奶油
      rect(t.x - 1, t.y - 4, t.w + 2, 5, creamTop);
      rect(t.x - 1, t.y - 4, t.w + 2, 1, "#ffffff");
      for (var dx = t.x + 1; dx < t.x + t.w - 3; dx += 7) {
        var dl = 3 + Math.floor(((dx - t.x) / 7) % 2);
        rect(dx, t.y + 1, 3, dl, creamTop);
      }
      // 金色糖珠
      for (var bx = t.x + 8; bx < t.x + t.w - 6; bx += 12) {
        rect(bx, t.y + 7, 2, 2, gold);
        rect(bx, t.y + 7, 1, 1, "#ffe9a3");
      }
      // 缎带
      if (t.ribbon) {
        rect(t.x, t.y + t.h - 10, t.w, 3, t.ribbon);
        rect(t.x, t.y + t.h - 10, t.w, 1, "#ffffff");
        rect(t.x, t.y + t.h - 8, t.w, 1, "rgba(36,26,58,0.18)");
      }
    }
  }

  function candleXs(count) {
    var xs = [];
    if (count <= 1) return [48];
    var span = Math.min(30, (count - 1) * 8);
    var start = 48 - span / 2;
    for (var i = 0; i < count; i++) {
      xs.push(Math.round(start + (span / (count - 1)) * i));
    }
    return xs;
  }

  // litMask: 数组，true 表示该蜡烛还亮着
  function drawCake(ctx, x, y, scale, opt) {
    if (!cakeBase) return;
    opt = opt || {};
    var time = opt.time || 0;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(scale, scale);
    if (opt.alpha !== undefined) ctx.globalAlpha = opt.alpha;
    ctx.drawImage(cakeBase, 0, 0);

    var count = opt.candleCount || DG.CONFIG.candleCount;
    var xs = candleXs(count);
    var lit = opt.lit || [];
    var bodyCols = ["#ff9fb1", "#8fe3d0", "#ffe9a3", "#4b3f8f", "#ffc857"];
    var dark = "#241a3a";

    for (var i = 0; i < xs.length; i++) {
      var cx = xs[i];
      // 蜡烛：深色描边 + 彩色烛身
      ctx.fillStyle = dark;
      ctx.fillRect(cx - 2, 9, 4, 10);
      ctx.fillStyle = bodyCols[i % bodyCols.length];
      ctx.fillRect(cx - 1, 10, 2, 8);
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.fillRect(cx - 1, 10, 1, 8);
      ctx.fillStyle = dark;
      ctx.fillRect(cx, 8, 1, 1);

      var isLit = lit.length ? lit[i] : true;
      if (isLit) {
        var wob = Math.round(Math.sin(time * 6 + i * 1.9));
        var fh = 6 + Math.round(Math.sin(time * 9 + i * 2.1) * 0.8);
        // 外焰（水滴形）
        ctx.fillStyle = "#ffc857";
        ctx.fillRect(cx + wob, 9 - fh, 1, 2);
        ctx.fillRect(cx - 1 + wob, 11 - fh, 3, fh - 2);
        ctx.fillRect(cx - 2 + wob, 12 - fh, 5, 2);
        // 内焰
        ctx.fillStyle = "#ffe9a3";
        ctx.fillRect(cx - 1 + wob, 12 - fh, 2, fh - 4);
        ctx.fillRect(cx + wob, 10 - fh, 1, 3);
        // 白芯
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(cx + wob, 13 - fh, 1, 2);
        // 烛芯根部
        ctx.fillStyle = "#ffc857";
        ctx.fillRect(cx - 1, 8, 3, 1);
      } else {
        // 熄灭后的青烟
        var sm = (time * 14 + i * 9) % 18;
        ctx.globalAlpha = Math.max(0, 1 - sm / 18) * 0.55;
        ctx.fillStyle = "#d9d2e8";
        ctx.fillRect(Math.round(cx + Math.sin(time * 2.4 + i) * 2), 8 - sm, 1, 2);
        ctx.globalAlpha = opt.alpha !== undefined ? opt.alpha : 1;
      }
    }
    ctx.restore();
  }

  // 开发期自检：返回所有矩阵行宽不一致的问题
  function validate() {
    var errs = [];
    var names = ["player", "companion", "slime", "moth", "puff", "elite"];
    for (var n = 0; n < names.length; n++) {
      var def = defs[names[n]];
      if (!def) { errs.push("missing " + names[n]); continue; }
      for (var f = 0; f < def.frames.length; f++) {
        var fr = def.frames[f];
        var w = fr[0].length;
        for (var y = 0; y < fr.length; y++) {
          if (fr[y].length !== w) {
            errs.push(names[n] + " frame" + f + " row" + y + ": " + fr[y].length + " != " + w);
          }
        }
      }
    }
    return errs;
  }

  return {
    define: define, init: init, draw: draw, size: size, dataURL: dataURL,
    drawBoss: drawBoss, drawCake: drawCake, candleXs: candleXs,
    validate: validate
  };
})();
