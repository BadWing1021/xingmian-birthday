// js/game/scenes.js — 游戏状态机、关卡流程、相机、Boss、演出与渲染
DG.Game = (function () {
  var U = DG.U, C = DG.CONFIG, Ent = DG.Ent;
  var W = C.virtualWidth, H = C.virtualHeight;
  var canvas = null, ctx = null;
  var g = null;
  var active = false, paused = false, pausedState = "playing";
  var frameCount = 0, fps = 60, fpsT = 0;

  function init(cv) {
    canvas = cv;
    ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;
  }

  // ---------- 状态 ----------
  function freshState() {
    return {
      levelIndex: 0, level: null,
      player: null, comp: null,
      enemies: [], projectiles: [], particles: [], pickups: [],
      flowers: [], ambient: [], meteors: [], whales: [],
      duoFx: null, duoSlowT: 0, meteorTimer: 10,
      boss: null, bossBarOn: false,
      cam: { x: 0 }, camZoom: 1, wingAppearT: 0,
      time: 0, timeScale: 1, hitstopT: 0,
      shakeT: 0, shakeAmp: 0, shakeDur: 0,
      state: "playing", inputLocked: false,
      run: { stars: 0, deaths: 0, guardianUsed: false, flowers: 0, resonance: 0, hasSword: false, hasWings: false },
      sword: null, arenaOpen: false, guardDead: false,
      finisherUsed: false, finisher: null,
      flags: { near: false, kill: false, elite: false },
      pending: [],
      idleT: 0, lastHurtStamp: 0,
      seq: null, victory: null, intro: null,
      flashT: 0, flashDur: 0, flashColor: "#ffffff",
      fade: { a: 0, dir: 0 },
      transitioning: false,
      debugBoxes: false,
      ended: false
    };
  }

  function startRun() {
    active = true;
    paused = false;
    if (canvas) canvas.style.filter = "";
    g = freshState();
    DG.Dialogue.reset();
    DG.HUD.reset();
    loadLevel(0);
    g.state = "playing";
    g.inputLocked = false;
    DG.Audio.playMusic("dream");
    queueLine(2.8, "D01");
    queueLine(5.6, "D02");
    queueLine(9.2, "D03");
    DG.HUD.sync(g);
  }

  function stop() {
    active = false;
    paused = false;
    if (canvas) canvas.style.filter = "";
    if (g) {
      g.player = null;
    }
    DG.Dialogue.clear();
    DG.HUD.reset();
  }

  function queueLine(delay, id) {
    g.pending.push({ t: delay, id: id });
  }

  function loadLevel(index) {
    var lv = DG.LEVELS[index];
    DG.Dialogue.clear();
    g.levelIndex = index;
    g.level = lv;
    var ps = lv.playerStart;
    g.player = Ent.createPlayer(ps.x, ps.y);
    g.player.hasWings = !!g.run.hasWings;
    g.player.airFlight = C.player.wingTime;
    g.comp = Ent.createCompanion(ps.x - 34, ps.y - 2);
    g.sword = null;
    g.arenaOpen = false;
    g.guardDead = false;
    g.enemies = [];
    for (var i = 0; i < lv.enemies.length; i++) {
      var e = lv.enemies[i];
      var en = Ent.createEnemy(e.type, e.x, e.y);
      g.enemies.push(en);
    }
    g.pickups = [];
    for (var s = 0; s < lv.stars.length; s++) {
      g.pickups.push({
        x: lv.stars[s].x, y: lv.stars[s].y, vx: 0, vy: 0,
        phase: U.rand(0, Math.PI * 2), life: 0, grounded: false
      });
    }
    g.projectiles = [];
    g.particles = [];
    g.flowers = Ent.createFlowers(lv);
    initAmbient(lv);
    g.meteors = [];
    g.meteorTimer = U.rand(8, 14);
    g.whales = lv.theme === "cloud" ? [
      { x: 90, y: 52, s: 1.0, sp: 3.2, phase: 0 },
      { x: 380, y: 88, s: 0.7, sp: 2.4, phase: 2 }
    ] : [];
    g.boss = lv.isBoss ? Ent.createBoss(lv.bossSpawn.x, lv.bossSpawn.y) : null;
    g.bossBarOn = false;
    g.player.hp = g.player.maxHp;
    g.cam.x = U.clamp(ps.x - W * 0.45, 0, Math.max(0, lv.width - W));
    g.transitioning = false;
    g.pending = [];

    if (!lv.isBoss) DG.HUD.showBanner(lv.name, lv.subtitle);
    DG.HUD.setBoss(false, 1);
    DG.HUD.sync(g);

    if (!lv.isBoss) {
      if (lv.id === "forest") queueLine(2.7, "D06");
      else if (lv.id === "guard") queueLine(2.7, "D27");
      else if (lv.id === "cloud") queueLine(2.7, "D11");
    }
  }

  // ---------- 更新 ----------
  function tick(dt) {
    if (!active || !g) return;
    frameCount++;
    fpsT += dt;
    if (fpsT >= 0.5) { fps = Math.round(frameCount / fpsT); frameCount = 0; fpsT = 0; }

    var wasHitstop = g.hitstopT > 0;
    var discarding = g.state === "transition";
    if (!paused) {
      update(dt);
    }
    DG.Dialogue.update(paused ? 0 : dt);
    // 顿帧期间不要把按键沿清掉，否则手快的一下会「没反应」
    if (!wasHitstop || discarding) {
      var gi = DG.Game.input;
      gi.jumpPressed = false;
      gi.attackPressed = false;
      gi.specialPressed = false;
    }
    render();
  }

  function update(dt) {
    g.time += dt;

    if (g.duoSlowT > 0) {
      g.duoSlowT -= dt;
      if (g.duoSlowT <= 0 && g.state === "playing") g.timeScale = 1;
    }
    updateAmbient(dt);
    if (g.duoFx) {
      g.duoFx.t += dt;
      if (g.duoFx.t > g.duoFx.dur) g.duoFx = null;
    }

    // 定时台词
    for (var i = g.pending.length - 1; i >= 0; i--) {
      g.pending[i].t -= dt;
      if (g.pending[i].t <= 0) {
        DG.Dialogue.line(g.pending[i].id);
        g.pending.splice(i, 1);
      }
    }

    // 闪屏
    if (g.flashT > 0) g.flashT = Math.max(0, g.flashT - dt);

    // 转场
    if (g.state === "transition") {
      updateTransition(dt);
      DG.HUD.sync(g);
      return;
    }

    // 顿帧（只冻结世界，不冻结演出计时）
    if (g.hitstopT > 0) {
      g.hitstopT -= dt;
      DG.HUD.sync(g);
      return;
    }

    if (g.intro) updateIntro(dt);
    if (g.state === "dead") updateDeath(dt);
    if (g.state === "victory") updateVictory(dt);

    if (g.state === "playing") {
      updateWorld(dt);
    } else if (g.state === "finisher") {
      updateFinisher(dt);
    } else {
      // 演出期间仍更新粒子与轻量视觉
      Ent.updateParticles(g, dt * 0.6);
    }

    updateCamera(dt);
    DG.HUD.sync(g);
    if (g.boss && g.bossBarOn) {
      DG.HUD.setBoss(true, Math.max(0, g.boss.hp / g.boss.maxHp), g.boss.stage === 2);
    } else {
      DG.HUD.setBoss(false, 1, false);
    }
  }

  function updateWorld(dt) {
    var sdt = dt * g.timeScale;

    Ent.updatePlayer(g.player, g, sdt);
    Ent.updateCompanion(g.comp, g, sdt);

    var i;
    for (i = g.enemies.length - 1; i >= 0; i--) {
      var e = g.enemies[i];
      Ent.updateEnemy(e, g, sdt);
      if (e.dead) g.enemies.splice(i, 1);
    }

    if (g.boss) Ent.updateBoss(g.boss, g, sdt);

    Ent.updateProjectiles(g, sdt);
    Ent.updatePickups(g, sdt);
    Ent.updateFlowers(g, sdt);
    Ent.updateParticles(g, sdt);

    // 震屏
    if (g.shakeT > 0) {
      g.shakeT -= dt;
      if (g.shakeT <= 0) g.shakeAmp = 0;
    }

    // 灰影侍从首次出现
    if (!g.flags.elite) {
      for (i = 0; i < g.enemies.length; i++) {
        if (g.enemies[i].type === "elite" && g.enemies[i].active) {
          g.flags.elite = true;
          DG.Dialogue.line("D07");
          break;
        }
      }
    }

    // 挂机彩蛋：60 秒未受伤且几乎不动
    var p = g.player;
    if (!p.dead && Math.abs(p.vx) < 6 && p.onGround && g.player.invulnTimer <= 0) {
      g.idleT += dt;
    } else {
      g.idleT = 0;
    }
    if (g.idleT > 60) {
      g.idleT = 0;
      DG.Dialogue.line("D22");
    }

    // 小 Boss 场：剑没拿到之前，雾墙封着出口
    if (g.level.isArena) {
      if (!g.arenaOpen && p.x > 424) {
        p.x = 424;
        p.vx = 0;
      }
      if (g.sword && !g.sword.taken) {
        g.sword.phase += dt;
        g.sword.age = (g.sword.age || 0) + dt;
        // 两秒后剑会自己飞向持有者，避免错过
        if (g.sword.age > 2.2) {
          var swx = p.x + p.w / 2 - g.sword.x;
          var swy = p.y + p.h / 2 - g.sword.y;
          var swd = Math.sqrt(swx * swx + swy * swy);
          if (swd > 4) {
            g.sword.x += swx / swd * 150 * dt;
            g.sword.y += swy / swd * 150 * dt;
          }
        }
        if (U.dist(g.sword.x, g.sword.y, p.x + p.w / 2, p.y + p.h / 2) < 34) {
          g.sword.taken = true;
          g.run.hasSword = true;
          g.arenaOpen = true;
          DG.Audio.sfx("sword");
          g.flashT = 0.16; g.flashDur = 0.16; g.flashColor = "#fff6d8";
          DG.Game.shake(3, 0.25);
          Ent.spawnParticles(g, g.sword.x, g.sword.y, 24, {
            color: DG.COLORS.gold, speed: 150, life: 0.9, gravity: -20, size: 2
          });
          Ent.spawnParticles(g, g.sword.x, g.sword.y, 14, {
            color: "#fff6d8", speed: 110, life: 0.8, gravity: -10, size: 1
          });
          DG.Dialogue.pushNow(DG.LINES.D29);
          DG.HUD.sync(g);
        }
      }
    }

    // 区域出口
    if (!g.level.isBoss &&
        (!g.level.isArena || g.arenaOpen) &&
        p.x + p.w > g.level.width - 26 && !g.transitioning) {
      beginTransition();
    }
  }

  function beginTransition() {
    g.transitioning = true;
    g.state = "transition";
    g.inputLocked = true;
    g.fade.dir = 1;
    g.fade.a = 0;
    DG.Audio.sfx("portal");
    Ent.spawnParticles(g, g.player.x + 8, g.player.y + 12, 14, {
      color: DG.COLORS.star, speed: 90, life: 0.7, gravity: -60, size: 1
    });
  }

  function updateTransition(dt) {
    if (g.fade.dir === 1) {
      g.fade.a += dt / 0.32;
      if (g.fade.a >= 1) {
        g.fade.a = 1;
        var next = g.levelIndex + 1;
        if (next < DG.LEVELS.length) {
          loadLevel(next);
          g.fade.dir = -1;
        } else {
          g.fade.dir = -1;
          g.fade.a = 0;
        }
      }
    } else if (g.fade.dir === -1) {
      g.fade.a -= dt / 0.32;
      if (g.fade.a <= 0) {
        g.fade.a = 0;
        g.fade.dir = 0;
        g.transitioning = false;
        // 黑幕完全退掉之后再进入对应状态：
        // Boss 入场若放在淡出中途，转场计时会被演出状态打断，屏幕会停在黑屏。
        if (g.level.isBoss) {
          startBossIntro();
        } else {
          g.state = "playing";
          g.inputLocked = false;
        }
      }
    }
  }

  function updateCamera(dt) {
    if (g.state === "dead" && g.player) {
      // 复活动画：把镜头平移到两人正中，允许短暂越出关卡边界
      var dt2 = g.player.x + g.player.w / 2 - W * 0.5;
      g.cam.x += (dt2 - g.cam.x) * Math.min(1, 5 * dt);
      return;
    }
    if (g.level.isBoss) {
      g.cam.x += (0 - g.cam.x) * Math.min(1, 6 * dt);
      return;
    }
    var target = g.player.x + g.player.w / 2 - W * 0.45;
    g.cam.x += (target - g.cam.x) * Math.min(1, 6 * dt);
    g.cam.x = U.clamp(g.cam.x, 0, Math.max(0, g.level.width - W));
  }

  // ---------- 死亡与复活 ----------
  function startDeath() {
    if (g.state === "dead" || g.state === "victory") return;
    g.state = "dead";
    g.inputLocked = true;
    g.timeScale = C.revive.slowMoScale;
    g.run.deaths++;
    g.seq = { t: 0, stage: 0, first: !g.run.guardianUsed };
    g.camZoom = 1;
    g.wingAppearT = 0;
    g.pending = [];
    DG.Dialogue.clear();
    if (canvas) canvas.style.filter = "saturate(0.5)";
    DG.Audio.sfx("bossIn");
    DG.HUD.sync(g);
  }

  function updateDeath(dt) {
    var s = g.seq;
    s.t += dt;
    var p = g.player, c = g.comp;

    // 时间停滞：镜头推近，只留她和身边那束光
    var zoomTarget = s.t < 3.0 ? 2.0 : 1;
    g.camZoom += (zoomTarget - g.camZoom) * Math.min(1, 5 * dt);
    if (s.t >= 4.3) g.camZoom = 1;
    if (g.wingAppearT > 0) g.wingAppearT = Math.max(0, g.wingAppearT - dt);

    if (c.state === "dash") Ent.updateCompanion(c, g, dt);
    else c.anim += dt;

    // 停滞的梦境里，光尘慢慢升起来
    if (Math.random() < dt * 10) {
      Ent.spawnParticles(g, p.x + p.w / 2 + U.rand(-16, 16), p.y + U.rand(0, 24), 1, {
        color: DG.COLORS.star, speed: 8, life: 1.0, gravity: -12, size: 1
      });
    }

    if (s.stage === 0 && s.t >= 0.2) {
      s.stage = 1;
      Ent.companionDash(c, p);
    }
    if (s.stage === 1 && s.t >= 0.5) {
      s.stage = 2;
      DG.Dialogue.push(DG.LINES.D08);
    }
    if (s.stage === 2 && s.t >= 1.5) {
      s.stage = 3;
      DG.Dialogue.pushNow(DG.LINES.D31);
    }
    if (s.stage === 3 && s.t >= 2.6) {
      s.stage = 4;
      // 轩桑的话落下之后，已有的翅膀会亮一下
      if (p.hasWings) {
        g.wingAppearT = 1.2;
        DG.Audio.sfx("wing");
      }
      g.flashT = 0.14; g.flashDur = 0.14; g.flashColor = "#fff6d8";
      DG.Game.shake(2, 0.25);
      DG.Audio.sfx("revive");
      Ent.spawnParticles(g, p.x + p.w / 2, p.y + 10, 16, {
        color: DG.COLORS.rose, speed: 90, life: 0.9, gravity: -40, size: 2
      });
      Ent.spawnParticles(g, p.x + p.w / 2, p.y + 10, 10, {
        color: DG.COLORS.star, speed: 70, life: 0.8, gravity: -30, size: 1
      });
      DG.HUD.sync(g);
    }
    if (s.stage === 4 && s.t >= 3.25) {
      s.stage = 5;
      p.dead = false;
      p.hp = p.maxHp;
      p.invulnTimer = C.revive.invulnAfterRevive;
      p.hurtTimer = 0;
      p.vx = 0; p.vy = 0;
      p.flying = 0;
      p.jumps = 0;
      p.airFlight = C.player.wingTime;
      for (var i = g.projectiles.length - 1; i >= 0; i--) {
        if (g.projectiles[i].owner === "enemy") {
          Ent.spawnParticles(g, g.projectiles[i].x, g.projectiles[i].y, 2, {
            color: DG.COLORS.mint, speed: 40, life: 0.3, gravity: 0, size: 1
          });
          g.projectiles.splice(i, 1);
        }
      }
      DG.Game.updateHUD();
    }
    if (s.stage === 5 && s.t >= 3.45) {
      s.stage = 6;
      if (s.first) {
        c.guardian = true;
        g.run.guardianUsed = true;
        DG.Audio.sfx("guardian");
        Ent.spawnParticles(g, c.x + c.w / 2, c.y + c.h / 2, 26, {
          color: DG.COLORS.gold, speed: 160, life: 0.9, gravity: -20, size: 2
        });
        DG.Dialogue.line("D10");
      }
      DG.HUD.sync(g);
    }
    if (s.t >= 4.3) {
      g.state = "playing";
      g.timeScale = 1;
      g.inputLocked = false;
      g.seq = null;
      g.camZoom = 1;
      g.wingAppearT = 0;
      if (canvas) canvas.style.filter = "";
      DG.Audio.sfx("pickup");
    }
  }

  // ---------- Boss 入场 ----------
  function startBossIntro() {
    g.state = "bossIntro";
    g.inputLocked = true;
    g.intro = { t: 0, dur: 9.4, said1: false, said2: false, said3: false };
    g.boss.active = true;
    g.boss.state = "intro";
    g.boss.descendT = 0;
    g.bossBarOn = false;
    DG.Dialogue.clear();
    DG.Audio.playMusic("boss");
    DG.Audio.sfx("bossIn");
    DG.HUD.sync(g);
  }

  function updateIntro(dt) {
    var it = g.intro;
    it.t += dt;

    if (!it.said1 && it.t > 1.0) { it.said1 = true; DG.Dialogue.line("D12"); }
    if (!it.said2 && it.t > 3.6) { it.said2 = true; DG.Dialogue.line("D13"); }
    if (!it.said3 && it.t > 6.2) { it.said3 = true; DG.Dialogue.line("D14"); }

    // 点击/攻击键可跳过入场演出
    if (it.t > 2.2 && (DG.Game.input.attackPressed || DG.Game.input.jumpPressed)) {
      it.t = it.dur;
    }

    if (it.t >= it.dur) {
      g.intro = null;
      g.state = "playing";
      g.inputLocked = false;
      g.boss.active = true;
      g.boss.state = "fight";
      g.boss.aiTimer = 1.6;
      g.bossBarOn = true;
      DG.Dialogue.clear();
      DG.HUD.setBoss(true, 1);
      g.flashT = 0.1; g.flashDur = 0.1; g.flashColor = "#ffd76b";
    }
  }

  function onBossPhase(phase) {
    if (phase === 2) {
      DG.Dialogue.line("D15");
      DG.Dialogue.line("D16");
    } else if (phase === 3) {
      DG.Dialogue.line("D17");
      DG.Dialogue.line("D18");
    }
  }

  function startBossStage2() {
    var b = g.boss;
    if (!b || b.stage === 2 || g.state !== "playing") return;
    b.stage = 2;
    b.state = "grow";
    b.growT = 0;
    b.scale = 1;
    b.hp = C.boss.stage2Hp;
    b.maxHp = C.boss.stage2Hp;
    b.phase = 4;
    b.patternIdx = 0;
    b.aiTimer = 1.8;
    b.pending = null;
    b.spiral = null;
    b.marks.length = 0;
    b.invuln = 2.2;
    b.cast = 2;
    b.dmgAcc = 0;
    b.contactCd = 2;
    g.inputLocked = true;

    // 清场：召唤物和残留弹幕一起化成灰
    for (var i = g.enemies.length - 1; i >= 0; i--) {
      var en = g.enemies[i];
      if (!en.dead) {
        Ent.spawnParticles(g, en.x + en.w / 2, en.y + en.h / 2, 8, {
          color: "#8d8aa0", speed: 90, life: 0.6, gravity: 100, size: 2
        });
      }
      g.enemies.splice(i, 1);
    }
    for (var j = g.projectiles.length - 1; j >= 0; j--) {
      if (g.projectiles[j].owner === "enemy") {
        Ent.spawnParticles(g, g.projectiles[j].x, g.projectiles[j].y, 2, {
          color: DG.COLORS.mint, speed: 40, life: 0.3, gravity: 0, size: 1
        });
        g.projectiles.splice(j, 1);
      }
    }

    g.flashT = 0.14; g.flashDur = 0.14; g.flashColor = "#fff6d8";
    DG.Game.shake(8, 0.6);
    DG.Audio.sfx("bossGrow");
    DG.Audio.playMusic("boss2");
    DG.Dialogue.pushNow(DG.LINES.D23);
    DG.Dialogue.push(DG.LINES.D24);
    DG.HUD.sync(g);
  }

  function startFinisher() {
    if (!g || g.state !== "playing" || g.finisher || g.finisherUsed) return;
    var b = g.boss, p = g.player, c = g.comp;
    if (!b || b.stage !== 2) return;

    g.finisherUsed = true;
    g.state = "finisher";
    g.inputLocked = true;
    g.bossBarOn = true;
    g.finisher = {
      t: 0, stage: 0, stageT: 0, spawnT: 0,
      hp0: C.boss.finalBlowHp, shots: []
    };

    b.hp = C.boss.finalBlowHp;
    b.maxHp = C.boss.stage2Hp;
    b.invuln = 999;
    b.dead = false;
    b.state = "frozen";
    b.flash = 0;
    b.alpha = 1;
    b.spiral = null;
    b.pending = null;
    b.marks.length = 0;

    for (var i = g.enemies.length - 1; i >= 0; i--) {
      var en = g.enemies[i];
      if (!en.dead) {
        Ent.spawnParticles(g, en.x + en.w / 2, en.y + en.h / 2, 8, {
          color: DG.COLORS.mint, speed: 90, life: 0.6, gravity: 100, size: 2
        });
      }
      g.enemies.splice(i, 1);
    }
    for (var j = g.projectiles.length - 1; j >= 0; j--) {
      if (g.projectiles[j].owner === "enemy") {
        Ent.spawnParticles(g, g.projectiles[j].x, g.projectiles[j].y, 2, {
          color: DG.COLORS.mint, speed: 40, life: 0.3, gravity: 0, size: 1
        });
        g.projectiles.splice(j, 1);
      }
    }

    // 摆位：轩桑左上，小明右下
    p.x = 394;
    p.y = 200;
    p.vx = 0;
    p.vy = 0;
    p.dead = false;
    p.onGround = true;
    p.facing = -1;
    p.flying = 0;
    p.hurtTimer = 0;
    p.invulnTimer = 999;
    p.attackTimer = 0;
    p.attackCooldown = 0;
    p.combo = 0;
    c.x = 64;
    c.y = 72;
    c.facing = 1;
    c.state = "idle";
    c.fireAnim = 0.3;
    g.cam.x = 0;
    g.camZoom = 1;

    DG.Dialogue.clear();
    DG.Dialogue.pushNow(DG.LINES.D32);
    DG.Audio.stopMusic();
    DG.Audio.sfx("bossGrow");
    DG.Game.shake(3, 0.3);
    g.flashT = 0.1; g.flashDur = 0.1; g.flashColor = "#ffe9a3";
    DG.HUD.sync(g);
  }

  function updateFinisher(dt) {
    var f = g.finisher, b = g.boss, p = g.player, c = g.comp;
    if (!f || !b) return;
    f.t += dt;
    p.anim += dt;
    c.anim += dt;
    c.bob = Math.sin(c.anim * 2.2) * 1.6;
    c.fireAnim = 0.25;
    b.anim += dt;
    b.flash = Math.max(0, b.flash - dt);

    if (f.stage === 0 && f.t >= 2.2) {
      f.stage = 1;
      f.spawnT = 0;
      DG.Audio.sfx("wing");
    }

    if (f.stage === 1) {
      f.spawnT -= dt;
      if (f.spawnT <= 0) {
        f.spawnT = 0.055;
        var bx = b.x - g.cam.x;
        f.shots.push({
          kind: "qi",
          sx: p.x + p.w / 2 - g.cam.x, sy: p.y + 8,
          tx: bx + U.rand(-24, 24), ty: b.y + 30 + U.rand(-22, 22),
          t: 0, life: U.rand(0.28, 0.34)
        });
        f.shots.push({
          kind: "star",
          sx: c.x + c.w / 2 - g.cam.x, sy: c.y + 4,
          tx: bx + U.rand(-28, 28), ty: b.y + 30 + U.rand(-26, 26),
          t: 0, life: U.rand(0.34, 0.42)
        });
      }
      for (var i = f.shots.length - 1; i >= 0; i--) {
        var s = f.shots[i];
        s.t += dt;
        if (s.t >= s.life) {
          f.shots.splice(i, 1);
          Ent.spawnParticles(g, s.tx, s.ty, 2, {
            color: s.kind === "qi" ? DG.COLORS.gold : DG.COLORS.mint,
            speed: 60, life: 0.3, gravity: 0, size: 1
          });
          b.flash = 0.06;
          if (Math.random() < 0.15) DG.Game.shake(1, 0.05);
        }
      }
      var k = Math.min(1, (f.t - 2.2) / 1.5);
      b.hp = Math.max(0, Math.round(f.hp0 * (1 - k)));

      if (f.t >= 3.75) {
        f.stage = 2;
        f.stageT = f.t;
        b.hp = 0;
        b.dead = true;
        b.state = "dying";
        DG.Audio.sfx("bossWail");
        DG.Audio.sfx("bossDie");
        DG.Game.shake(8, 0.7);
        g.flashT = 0.16; g.flashDur = 0.16; g.flashColor = "#fff6d8";
        Ent.spawnParticles(g, b.x, b.y + 40, 46, {
          color: DG.COLORS.rose, speed: 180, life: 1.3, gravity: -20, size: 2
        });
        Ent.spawnParticles(g, b.x, b.y + 40, 30, {
          color: "#8d8aa0", speed: 130, life: 1.1, gravity: -10, size: 2
        });
        DG.Dialogue.pushNow({
          speaker: "boss", text: DG.LINES.D19.text, duration: 2.0
        });
      }
    }

    if (f.stage === 2) {
      b.alpha = Math.max(0, 1 - (f.t - f.stageT) / 1.2);
      if (f.t - f.stageT >= 2.0) {
        g.finisher = null;
        g.state = "victory";
        g.victory = {
          t: 0, stage: 3,
          cakeY: -110, cakeAlpha: 0, skyCrack: 0,
          finisherDone: true
        };
        DG.Dialogue.pushNow({
          speaker: "sender", text: DG.LINES.D21.text, duration: 3.0
        });
        DG.Audio.playMusic("victory");
        g.flashT = 0.1; g.flashDur = 0.1; g.flashColor = "#fff6d8";
        DG.HUD.sync(g);
      }
    }

    Ent.updateParticles(g, dt);
    if (f) {
      for (var j = f.shots.length - 1; j >= 0; j--) {
        f.shots[j].t += dt;
        if (f.shots[j].t >= f.shots[j].life) f.shots.splice(j, 1);
      }
    }
  }

  function onBossDefeated() {
    if (g.victory) return;
    g.state = "victory";
    g.inputLocked = true;
    g.boss.dead = true;
    g.boss.state = "dying";
    g.boss.hp = 0;
    g.bossBarOn = true;
    g.victory = { t: 0, stage: 0, cakeY: -110, cakeAlpha: 0, skyCrack: 0 };
    g.timeScale = 0.2;
    g.flashT = 0.12; g.flashDur = 0.12; g.flashColor = "#ffffff";
    DG.Game.shake(8, 0.5);
    DG.Audio.sfx("bossDie");
    DG.Audio.stopMusic();
    DG.HUD.setBoss(true, 0);
    DG.HUD.sync(g);
  }

  function updateVictory(dt) {
    var v = g.victory;
    v.t += dt;
    var b = g.boss;

    if (v.stage === 0 && v.t > 1.0) {
      v.stage = 1;
      g.timeScale = 1;
      DG.Audio.sfx("victory");
    }
    if (v.stage === 1) {
      // 灰霾缓缓下落、散开；巨大形态会慢慢缩回原来的样子
      b.y = Math.min(210, b.y + 26 * dt);
      if (b.scale > 1.2) b.scale = Math.max(1.2, b.scale - dt * 0.6);
      b.alpha = Math.max(0, 1 - Math.max(0, v.t - 2.0) / 1.6);
      if (v.t > 1.0 && !v.said19) { v.said19 = true; DG.Dialogue.line("D19"); }
      if (b.alpha <= 0) {
        v.stage = 2;
        DG.Audio.sfx("bossDie");
        Ent.spawnParticles(g, b.x, b.y + 30, 40, {
          color: DG.COLORS.rose, speed: 170, life: 1.4, gravity: -40, size: 2
        });
        Ent.spawnParticles(g, b.x, b.y + 30, 26, {
          color: "#9a9aa8", speed: 120, life: 1.2, gravity: -30, size: 2
        });
      }
    }
    if (v.stage === 2) {
      if (!v.said20 && v.t > 3.6) { v.said20 = true; DG.Dialogue.line("D20"); }
      if (v.t > 5.2) {
        v.stage = 3;
        v.skyCrack = 0;
        DG.Audio.playMusic("victory");
        DG.Dialogue.line("D21");
      }
    }
    if (v.stage === 3) {
      v.skyCrack = Math.min(1, v.skyCrack + dt * 0.8);
      v.cakeY += (128 - v.cakeY) * Math.min(1, 1.5 * dt);
      v.cakeAlpha = Math.min(1, v.cakeAlpha + dt * 0.9);
      if (v.t > (v.finisherDone ? 4.0 : 8.4)) {
        v.stage = 4;
        if (canvas) canvas.style.transition = "filter .8s";
        g.fade.dir = 1;
        g.fade.a = 0;
      }
    }
    if (v.stage === 4) {
      g.fade.a = Math.min(1, g.fade.a + dt / 0.7);
      if (g.fade.a >= 1 && !g.ended) {
        g.ended = true;
        DG.U.Save.set("dg_cleared", "1");
        var stats = {
          stars: g.run.stars,
          deaths: g.run.deaths,
          guardianUsed: g.run.guardianUsed,
          flowers: g.run.flowers,
          plain: false
        };
        active = false;
        if (canvas) canvas.style.filter = "";
        DG.App.enterEnding(stats);
      }
    }
    Ent.updateParticles(g, dt);
    for (var i = g.projectiles.length - 1; i >= 0; i--) g.projectiles.splice(i, 1);
    updateCamera(dt);
  }

  // ---------- 共鸣合击 ----------
  function addResonance(v) {
    if (!g || g.state !== "playing" || !v) return;
    g.run.resonance = Math.min(C.resonance.max, g.run.resonance + v);
  }

  function useResonance() {
    if (!g || g.state !== "playing" || g.inputLocked) return false;
    if (g.run.resonance < C.resonance.max) return false;
    g.run.resonance = 0;
    g.duoFx = { t: 0, dur: 1.05 };
    g.duoSlowT = 0.45;
    g.timeScale = 0.3;
    g.flashT = 0.12; g.flashDur = 0.12; g.flashColor = "#fff6d8";
    DG.Game.shake(5, 0.3);
    DG.Audio.sfx("resonance");

    var p = g.player;
    var px = p.x + p.w / 2, py = p.y + 12;
    DG.Dialogue.pushNow(DG.LINES.DUO);
    for (var i = g.enemies.length - 1; i >= 0; i--) {
      var e = g.enemies[i];
      if (!e.dead) Ent.hitEnemy(e, g, C.resonance.damageEnemy, px, 0);
    }
    if (g.boss && g.boss.active && !g.boss.dead) {
      Ent.hitBoss(g.boss, g, C.resonance.damageBoss, 0);
    }
    for (var j = g.projectiles.length - 1; j >= 0; j--) {
      if (g.projectiles[j].owner === "enemy") {
        Ent.spawnParticles(g, g.projectiles[j].x, g.projectiles[j].y, 2, {
          color: DG.COLORS.mint, speed: 40, life: 0.3, gravity: 0, size: 1
        });
        g.projectiles.splice(j, 1);
      }
    }
    Ent.healPlayer(p, C.resonance.heal);
    Ent.spawnParticles(g, px, py, 26, {
      color: DG.COLORS.rose, speed: 170, life: 1.1, gravity: -30, size: 2
    });
    Ent.spawnParticles(g, g.comp.x + 8, g.comp.y + 12, 18, {
      color: DG.COLORS.gold, speed: 130, life: 0.9, gravity: -20, size: 2
    });
    DG.Game.updateHUD();
    return true;
  }

  // ---------- 触发回调 ----------
  function unlockWings() {
    if (!g || !g.player || g.run.hasWings) return;
    var p = g.player;
    Ent.grantWings(p, g);
    g.wingAppearT = 1.4;
    g.flashT = 0.14; g.flashDur = 0.14; g.flashColor = "#fff6d8";
    DG.Game.shake(3, 0.3);
    DG.Audio.sfx("wing");
    DG.Audio.sfx("guardian");
    Ent.spawnParticles(g, p.x + p.w / 2, p.y + 10, 30, {
      color: DG.COLORS.rose, speed: 140, life: 1.0, gravity: -40, size: 2
    });
    Ent.spawnParticles(g, p.x + p.w / 2, p.y + 10, 18, {
      color: DG.COLORS.star, speed: 100, life: 0.9, gravity: -30, size: 1
    });
    DG.HUD.showBanner("羽化", "星光够数了，翅膀长了出来");
    DG.Dialogue.pushNow(DG.LINES.D33);
    DG.HUD.sync(g);
  }

  function onGuardDefeated(e) {
    if (g.guardDead) return;
    g.guardDead = true;
    g.sword = { x: 240, y: 194, phase: 0, taken: false, age: 0 };
    // 清掉守卫残留的弹幕
    for (var pi = g.projectiles.length - 1; pi >= 0; pi--) {
      if (g.projectiles[pi].owner === "enemy") {
        Ent.spawnParticles(g, g.projectiles[pi].x, g.projectiles[pi].y, 2, {
          color: DG.COLORS.mint, speed: 40, life: 0.3, gravity: 0, size: 1
        });
        g.projectiles.splice(pi, 1);
      }
    }
    DG.Audio.sfx("guardDown");
    DG.Game.shake(7, 0.5);
    DG.Dialogue.line("D28");
    Ent.spawnParticles(g, e.x + e.w / 2, e.y + e.h / 2, 26, {
      color: DG.COLORS.rose, speed: 160, life: 0.9, gravity: 40, size: 2
    });
    Ent.spawnParticles(g, e.x + e.w / 2, e.y + e.h / 2, 16, {
      color: DG.COLORS.star, speed: 120, life: 0.8, gravity: 20, size: 2
    });
    DG.HUD.sync(g);
  }

  function onGuardEnraged() {
    DG.Dialogue.line("D30");
    DG.Game.shake(4, 0.3);
  }

  function notifyEnemyNear() {
    if (!g.flags.near) {
      g.flags.near = true;
      DG.Dialogue.line("D04");
    }
  }

  function notifyKill() {
    if (!g.flags.kill) {
      g.flags.kill = true;
      DG.Dialogue.line("D05");
    }
  }

  function updateHUD() {
    if (g) DG.HUD.sync(g);
  }

  function shake(amp, dur) {
    if (U.reducedMotion) return;
    if (!g) return;
    g.shakeAmp = Math.max(g.shakeAmp, amp);
    g.shakeT = Math.max(g.shakeT, dur);
    g.shakeDur = Math.max(g.shakeDur || 0.01, dur);
  }

  function hitstop(t) {
    if (!g) return;
    g.hitstopT = Math.max(g.hitstopT, t);
  }

  function pause() {
    if (!active || paused) return;
    if (g.state === "victory" || g.state === "dead" || g.state === "finisher") {
      // 演出中不进入暂停，避免时间轴混乱
      return;
    }
    paused = true;
    pausedState = g.state;
    DG.Input.clear();
    DG.HUD.showPause(true);
  }

  function resume() {
    if (!paused) return;
    paused = false;
    DG.HUD.showPause(false);
  }

  function togglePause() {
    if (paused) resume(); else pause();
  }

  function isPaused() { return paused; }

  // ---------- 渲染 ----------
  function render() {
    if (!g || !ctx) return;
    var cam = g.cam;
    var shakeX = 0, shakeY = 0;
    if (g.shakeT > 0 && !U.reducedMotion) {
      var k = g.shakeT / Math.max(0.01, g.shakeDur);
      shakeX = (Math.random() * 2 - 1) * g.shakeAmp * k;
      shakeY = (Math.random() * 2 - 1) * g.shakeAmp * k * 0.6;
    }

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // 推近镜头时给画面外一点梦底色，避免边缘露出空白
    var base = ctx.createLinearGradient(0, 0, 0, H);
    base.addColorStop(0, "#080c1e");
    base.addColorStop(1, "#1b2450");
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, W, H);

    var z = g.camZoom || 1;
    var zoomed = z > 1.001;

    if (zoomed) {
      var zf = getZoomFocus();
      ctx.save();
      ctx.translate(zf.x, zf.y);
      ctx.scale(z, z);
      ctx.translate(-zf.x, -zf.y);
    }

    drawBackground(cam.x, g.time);
    drawAmbient(true);

    ctx.save();
    // 世界坐标绘制函数内部已经减过相机，这里只叠加震屏，避免相机被应用两次
    ctx.translate(shakeX, shakeY);
    drawGate();
    drawMarks();
    drawCinematicGround();
    drawPlatforms();
    drawPickups();
    drawFlowers();
    drawSwordPickup();
    drawEnemies();
    drawCompanion();
    drawPlayer();
    drawBoss();
    drawProjectiles();
    drawParticles();
    drawAmbient(false);
    drawDuoFx();
    drawFinisherFx();
    if (g.victory && g.victory.stage >= 3) drawVictoryCake();
    if (g.debugBoxes) drawDebugBoxes();
    ctx.restore();

    if (zoomed) ctx.restore();

    drawOverlays();
    ctx.restore();
  }

  function drawBackground(camx, time) {
    var theme = g.level.theme;

    // 天空
    var grd = ctx.createLinearGradient(0, 0, 0, H);
    if (theme === "meadow") { grd.addColorStop(0, "#080c1e"); grd.addColorStop(0.6, "#1b2450"); grd.addColorStop(1, "#2b2450"); }
    else if (theme === "forest") { grd.addColorStop(0, "#070a18"); grd.addColorStop(0.5, "#1a1740"); grd.addColorStop(1, "#221a3a"); }
    else if (theme === "cloud") { grd.addColorStop(0, "#0b1026"); grd.addColorStop(0.45, "#2b2a63"); grd.addColorStop(1, "#3d3f7a"); }
    else { grd.addColorStop(0, "#0a0a10"); grd.addColorStop(0.6, "#23232e"); grd.addColorStop(1, "#2e2e3a"); }
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);

    var i;
    // 星星（远景）
    ctx.fillStyle = "#f6f1e7";
    for (i = 0; i < 46; i++) {
      var sx = ((i * 97 + 31) % 1900) - 40;
      var sy = 12 + ((i * 53) % 120);
      var px = sx - camx * 0.12;
      px = ((px % 560) + 560) % 560 - 40;
      var tw = 0.4 + 0.6 * Math.abs(Math.sin(time * 0.8 + i));
      if (tw > 0.62) {
        ctx.globalAlpha = tw;
        ctx.fillRect(Math.round(px), sy, 1, 1);
      }
    }
    ctx.globalAlpha = 1;

    if (theme === "meadow") {
      // 大月亮
      var mx = 372 - camx * 0.06;
      ctx.save();
      var moonGlow = ctx.createRadialGradient(mx, 62, 26, mx, 62, 84);
      moonGlow.addColorStop(0, "rgba(255,233,163,0.26)");
      moonGlow.addColorStop(0.45, "rgba(255,233,163,0.10)");
      moonGlow.addColorStop(1, "rgba(255,233,163,0)");
      ctx.fillStyle = moonGlow;
      ctx.beginPath(); ctx.arc(mx, 62, 84, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#f6f1e7";
      ctx.beginPath(); ctx.arc(mx, 62, 30, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#e9e2d2";
      ctx.fillRect(mx - 12, 54, 6, 5);
      ctx.fillRect(mx + 6, 68, 8, 4);
      ctx.fillRect(mx - 2, 74, 4, 3);
      ctx.restore();

      drawHills(camx, 0.18, 208, "#1b2450", 0);
      drawHills(camx, 0.34, 216, "#241a3a", 60);

      // 漂浮光点
      ctx.fillStyle = "#ffe9a3";
      for (i = 0; i < 16; i++) {
        var fx = ((i * 173 + 60) % 1700) - camx * 0.55;
        fx = ((fx % 540) + 540) % 540 - 30;
        var fy = 150 + Math.sin(time * 0.7 + i * 1.3) * 26;
        ctx.globalAlpha = 0.25 + 0.35 * Math.abs(Math.sin(time + i));
        ctx.fillRect(Math.round(fx), Math.round(fy), 1, 1);
      }
      ctx.globalAlpha = 1;
    } else if (theme === "forest") {
      // 发光树干
      for (i = 0; i < 9; i++) {
        var tx = 40 + i * 260 - camx * 0.42;
        tx = ((tx % 2340) + 2340) % 2340 - 100;
        var th = 150 + (i % 3) * 26;
        ctx.fillStyle = "#141a38";
        ctx.fillRect(Math.round(tx), 224 - th, 22, th);
        ctx.fillStyle = "#2b3a78";
        ctx.fillRect(Math.round(tx) + 22, 224 - th, 3, th);
        ctx.globalAlpha = 0.18;
        ctx.fillStyle = "#8fe3d0";
        ctx.fillRect(Math.round(tx) + 6, 224 - th + 16, 2, th - 30);
        ctx.globalAlpha = 1;
        // 树冠光斑
        ctx.fillStyle = "#ffc857";
        for (var ck = 0; ck < 5; ck++) {
          var cx = Math.round(tx) + 4 + ck * 5;
          var cy = 224 - th + 10 + ((i + ck) % 3) * 9;
          ctx.globalAlpha = 0.25 + 0.3 * Math.abs(Math.sin(time * 1.2 + ck + i));
          ctx.fillRect(cx, cy, 2, 2);
        }
        ctx.globalAlpha = 1;
        // 地面树根
        ctx.fillStyle = "#241a3a";
        ctx.fillRect(Math.round(tx) - 6, 224, 10, 5);
      }
      // 萤火虫
      for (i = 0; i < 22; i++) {
        var fxx = ((i * 211 + 40) % 2200) - camx * 0.7;
        fxx = ((fxx % 600) + 600) % 600 - 40;
        var fyy = 96 + Math.sin(time * 0.9 + i * 2.1) * 44;
        ctx.fillStyle = i % 3 === 0 ? "#8fe3d0" : "#ffe9a3";
        ctx.globalAlpha = 0.3 + 0.5 * Math.abs(Math.sin(time * 1.4 + i));
        ctx.fillRect(Math.round(fxx), Math.round(fyy), 1, 1);
      }
      ctx.globalAlpha = 1;
      // 雾带
      ctx.fillStyle = "rgba(75,63,143,0.18)";
      ctx.fillRect(0, 168, W, 56);
    } else if (theme === "cloud") {
      // 极光
      for (i = 0; i < 4; i++) {
        ctx.globalAlpha = 0.055 + i * 0.012;
        ctx.fillStyle = i % 2 ? "#8fe3d0" : "#4b3f8f";
        ctx.beginPath();
        ctx.moveTo(0, 40 + i * 18);
        for (var xx = 0; xx <= W; xx += 16) {
          ctx.lineTo(xx, 40 + i * 18 + Math.sin(xx * 0.012 + time * 0.4 + i) * 16);
        }
        ctx.lineTo(W, 0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
      }
      ctx.globalAlpha = 1;
      // 远景钟表（Boss 的暗示）
      for (i = 0; i < 3; i++) {
        var clx = 130 + i * 210 - camx * 0.5;
        clx = ((clx % 640) + 640) % 640 - 60;
        var cly = 54 + i * 16;
        ctx.globalAlpha = 0.24;
        ctx.strokeStyle = "#ffe9a3";
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(clx, cly, 11, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(clx, cly); ctx.lineTo(clx, cly - 7); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(clx, cly); ctx.lineTo(clx + 5, cly + 2); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      drawWhales(camx, time);
      // 云海
      for (i = 0; i < 7; i++) {
        var cx2 = i * 190 - camx * 0.3;
        cx2 = ((cx2 % 1200) + 1200) % 1200 - 120;
        drawCloudShape(cx2, 196 + (i % 2) * 8, 90 + (i % 3) * 16, 18, "rgba(246,241,231,0.14)");
      }
    } else {
      // 遗忘王座：灰色旋涡（柔和径向光 + 极淡弧线）
      var vortex = ctx.createRadialGradient(240, 96, 8, 240, 96, 200);
      vortex.addColorStop(0, "rgba(140,140,160,0.20)");
      vortex.addColorStop(0.45, "rgba(92,92,107,0.11)");
      vortex.addColorStop(1, "rgba(58,58,72,0)");
      ctx.fillStyle = vortex;
      ctx.fillRect(0, 0, W, H);
      ctx.save();
      ctx.globalAlpha = 0.07;
      ctx.strokeStyle = "#a9a4b8";
      ctx.lineWidth = 1;
      for (i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(240, 100, 58 + i * 34 + Math.sin(time * 0.3 + i) * 5, 0.4 + time * 0.06, 2.5 + time * 0.06);
        ctx.stroke();
      }
      ctx.restore();
      // 褪色的挂旗
      var cols = ["#7a5560", "#5c6b7a", "#6b627a"];
      for (i = 0; i < 6; i++) {
        ctx.fillStyle = cols[i % 3];
        ctx.globalAlpha = 0.2;
        var rx = 26 + i * 92;
        var ry = 18 + (i % 3) * 9;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx + 22, ry);
        ctx.lineTo(rx + 22, ry + 15);
        ctx.lineTo(rx + 11, ry + 21);
        ctx.lineTo(rx, ry + 15);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      // 停摆的钟
      ctx.globalAlpha = 0.3;
      ctx.strokeStyle = "#cdc7b8";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(408, 62, 22, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(408, 62); ctx.lineTo(408, 46); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(408, 62); ctx.lineTo(420, 67); ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // 底部渐隐
    var g2 = ctx.createLinearGradient(0, 190, 0, H);
    g2.addColorStop(0, "rgba(11,16,38,0)");
    g2.addColorStop(1, "rgba(11,16,38,0.55)");
    ctx.fillStyle = g2;
    ctx.fillRect(0, 190, W, H - 190);
  }

  function drawHills(camx, factor, baseY, color, offset) {
    ctx.fillStyle = color;
    for (var i = -1; i < 8; i++) {
      var hx = i * 120 - ((camx * factor + offset) % 120);
      ctx.beginPath();
      ctx.moveTo(hx - 10, baseY);
      ctx.lineTo(hx + 60, baseY - 46 - (i % 3) * 14);
      ctx.lineTo(hx + 130, baseY);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawCloudShape(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x + w * 0.25, y, h * 0.6, Math.PI, Math.PI * 2);
    ctx.arc(x + w * 0.5, y - h * 0.25, h * 0.75, Math.PI, Math.PI * 2);
    ctx.arc(x + w * 0.78, y, h * 0.55, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(x + w * 0.1, y, w * 0.8, h * 0.5);
  }

  // ---------- 梦境氛围 ----------
  function initAmbient(lv) {
    var theme = lv.theme;
    var conf = {
      meadow: { colors: ["#ff9fb1", "#ffe9a3", "#8fe3d0"], vy: -9, count: 24 },
      forest: { colors: ["#8fe3d0", "#ffe9a3"], vy: -6, count: 22 },
      cloud: { colors: ["#f6f1e7", "#8fe3d0", "#ffe9a3"], vy: 7, count: 26 },
      throne: { colors: ["#8d8aa0", "#ff9fb1"], vy: -5, count: 18 }
    }[theme] || { colors: ["#ffe9a3"], vy: -5, count: 18 };
    g.ambient = [];
    for (var i = 0; i < conf.count; i++) {
      g.ambient.push({
        x: U.rand(0, W),
        y: U.rand(0, H),
        vy: conf.vy * U.rand(0.6, 1.4),
        phase: U.rand(0, Math.PI * 2),
        sway: U.rand(5, 14),
        size: U.rand(0, 10) < 2 ? 2 : 1,
        color: U.pick(conf.colors),
        back: Math.random() < 0.65
      });
    }
  }

  function updateAmbient(dt) {
    var i, m;
    for (i = 0; i < g.ambient.length; i++) {
      m = g.ambient[i];
      m.phase += dt;
      m.y += m.vy * dt;
      if (m.y < -12) m.y = H + 12;
      if (m.y > H + 12) m.y = -12;
    }
    // 流星：只在草甸和云海
    if (g.level && !U.reducedMotion &&
        (g.level.theme === "meadow" || g.level.theme === "cloud")) {
      g.meteorTimer -= dt;
      if (g.meteorTimer <= 0) {
        g.meteorTimer = U.rand(9, 16);
        g.meteors.push({
          x: U.rand(80, W - 40), y: U.rand(16, 78),
          vx: 150, vy: 55, life: 1.3
        });
      }
    }
    for (i = g.meteors.length - 1; i >= 0; i--) {
      var mt = g.meteors[i];
      mt.x += mt.vx * dt;
      mt.y += mt.vy * dt;
      mt.life -= dt;
      if (mt.life <= 0) g.meteors.splice(i, 1);
    }
    // 星鲸缓慢漂游
    for (i = 0; i < g.whales.length; i++) {
      var wh = g.whales[i];
      wh.x += wh.sp * dt;
      if (wh.x > W + 150) wh.x = -150;
    }
  }

  function drawAmbient(front) {
    var i;
    for (i = 0; i < g.ambient.length; i++) {
      var m = g.ambient[i];
      if (m.back === front) continue;
      var sx = m.x + Math.sin(m.phase * 0.7) * m.sway;
      ctx.globalAlpha = 0.16 + 0.18 * Math.abs(Math.sin(m.phase * 0.9));
      ctx.fillStyle = m.color;
      ctx.fillRect(Math.round(sx), Math.round(m.y), m.size, m.size);
    }
    if (!front) {
      for (i = 0; i < g.meteors.length; i++) {
        var mt = g.meteors[i];
        var a = Math.min(1, mt.life / 0.5);
        var grd = ctx.createLinearGradient(mt.x, mt.y, mt.x - 64, mt.y - 24);
        grd.addColorStop(0, "rgba(255,233,163," + (0.8 * a) + ")");
        grd.addColorStop(1, "rgba(255,233,163,0)");
        ctx.strokeStyle = grd;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(mt.x, mt.y);
        ctx.lineTo(mt.x - 64, mt.y - 24);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawWhales(camx, time) {
    for (var i = 0; i < g.whales.length; i++) {
      var w = g.whales[i];
      var span = W + 320;
      var sx = w.x - camx * 0.12 + 160;
      sx = ((sx % span) + span) % span - 160;
      var sy = w.y + Math.sin(time * 0.5 + w.phase) * 6;
      var sc = w.s;
      ctx.save();
      ctx.globalAlpha = 0.13;
      ctx.fillStyle = "#8fe3d0";
      ctx.beginPath();
      ctx.ellipse(sx, sy, 52 * sc, 15 * sc, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(sx - 46 * sc, sy);
      ctx.lineTo(sx - 68 * sc, sy - 18 * sc);
      ctx.lineTo(sx - 60 * sc, sy);
      ctx.lineTo(sx - 68 * sc, sy + 18 * sc);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(sx - 2 * sc, sy + 11 * sc);
      ctx.lineTo(sx - 20 * sc, sy + 26 * sc);
      ctx.lineTo(sx + 8 * sc, sy + 13 * sc);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 0.32;
      ctx.fillStyle = "#ffe9a3";
      for (var k = 0; k < 4; k++) {
        ctx.fillRect(
          Math.round(sx - 22 * sc + k * 13 * sc),
          Math.round(sy - 12 * sc + (k % 2) * 3),
          2, 2
        );
      }
      ctx.restore();
    }
  }

  function drawCinematicGround() {
    if ((g.camZoom || 1) <= 1.001 || g.state !== "dead") return;
    var theme = g.level.theme;
    var top = theme === "cloud" ? "#f6f1e7" : theme === "throne" ? "#5c5c6b" : "#6fbf73";
    var topLight = theme === "cloud" ? "#c4f5e9" : theme === "throne" ? "#7a7fa3" : "#8fe3d0";
    var body = theme === "cloud" ? "#2f5a6b" : theme === "throne" ? "#3a3d5c" : "#2a2145";
    var bodyDark = theme === "cloud" ? "#213f4e" : theme === "throne" ? "#2b2b36" : "#1b1740";
    var x0 = g.cam.x - 300;
    var w = W + 600;
    ctx.fillStyle = bodyDark;
    ctx.fillRect(x0, 224, w, 46);
    ctx.fillStyle = body;
    ctx.fillRect(x0, 229, w, 41);
    ctx.fillStyle = top;
    ctx.fillRect(x0, 224, w, 5);
    ctx.fillStyle = topLight;
    for (var tx = x0; tx < x0 + w; tx += 7) {
      var gh = 2 + Math.floor((tx / 7) % 3);
      ctx.fillRect(tx, 225 - gh, 2, gh);
    }
  }

  function drawGate() {
    if (g.level.isBoss) return;
    if (g.level.isArena && !g.arenaOpen) {
      var wx = g.level.width - 56 - g.cam.x;
      var fog = ctx.createLinearGradient(wx, 0, wx + 56, 0);
      fog.addColorStop(0, "rgba(141,138,160,0)");
      fog.addColorStop(0.45, "rgba(141,138,160,0.26)");
      fog.addColorStop(1, "rgba(255,159,177,0.34)");
      ctx.fillStyle = fog;
      ctx.fillRect(wx, 30, 56, 196);
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.12 * Math.sin(g.time * 2.4);
      ctx.strokeStyle = "#ff9fb1";
      ctx.lineWidth = 1;
      if (ctx.setLineDash) ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.moveTo(wx + 34, 34);
      ctx.lineTo(wx + 34, 222);
      ctx.stroke();
      if (ctx.setLineDash) ctx.setLineDash([]);
      ctx.restore();
      return;
    }
    var gx = g.level.width - 40;
    var sx = gx - g.cam.x;
    if (sx > W + 40 || sx < -60) return;
    var t = g.time;
    ctx.save();
    ctx.globalAlpha = 0.18 + 0.06 * Math.sin(t * 2);
    var grd = ctx.createRadialGradient(sx + 16, 190, 4, sx + 16, 190, 46);
    grd.addColorStop(0, "#ffe9a3");
    grd.addColorStop(1, "rgba(75,63,143,0)");
    ctx.fillStyle = grd;
    ctx.fillRect(sx - 34, 140, 100, 100);
    ctx.globalAlpha = 1;
    // 门框
    ctx.fillStyle = "#2b2450";
    ctx.fillRect(sx, 152, 32, 72);
    ctx.fillStyle = "#0b1026";
    ctx.fillRect(sx + 4, 156, 24, 68);
    ctx.strokeStyle = "#ffe9a3";
    ctx.lineWidth = 1;
    ctx.strokeRect(sx + 0.5, 152.5, 31, 71);
    // 星尘
    for (var i = 0; i < 8; i++) {
      var py = 160 + ((t * 24 + i * 9) % 60);
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = "#ffe9a3";
      ctx.fillRect(sx + 6 + (i * 7) % 20, Math.round(py), 1, 1);
    }
    ctx.restore();
  }

  function drawMarks() {
    if (!g.boss || !g.boss.marks) return;
    var marks = g.boss.marks;
    for (var i = 0; i < marks.length; i++) {
      var m = marks[i];
      if (m.pillar) {
        var psx = m.x - g.cam.x;
        ctx.save();
        ctx.globalAlpha = 0.25 + 0.35 * Math.abs(Math.sin(g.time * 18));
        ctx.strokeStyle = "#ff6b6b";
        ctx.lineWidth = 1;
        if (ctx.setLineDash) ctx.setLineDash([3, 5]);
        ctx.beginPath();
        ctx.moveTo(psx, 26);
        ctx.lineTo(psx, 224);
        ctx.stroke();
        if (ctx.setLineDash) ctx.setLineDash([]);
        ctx.restore();
        continue;
      }
      var k = 1 - m.t / m.max;
      var r = m.rain ? 8 : 26 * (0.4 + k * 0.6);
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = m.rain ? "#ff9fb1" : "#ff6b6b";
      ctx.lineWidth = 1;
      var msx = m.x - g.cam.x;
      ctx.beginPath();
      ctx.ellipse(msx, 218, r, r * 0.35, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 0.18;
      ctx.fillStyle = m.rain ? "#ff9fb1" : "#ff6b6b";
      ctx.fill();
      ctx.restore();
    }
  }

  function drawPlatforms() {
    var theme = g.level.theme;
    var plats = g.level.platforms;
    var topColor = theme === "cloud" ? "#f6f1e7" : theme === "throne" ? "#5c5c6b" : "#6fbf73";
    var topLight = theme === "cloud" ? "#c4f5e9" : theme === "throne" ? "#7a7fa3" : "#8fe3d0";
    var body = theme === "cloud" ? "#2f5a6b" : theme === "throne" ? "#3a3d5c" : "#2a2145";
    var bodyDark = theme === "cloud" ? "#213f4e" : theme === "throne" ? "#2b2b36" : "#1b1740";

    for (var i = 0; i < plats.length; i++) {
      var pl = plats[i];
      var sx = pl.x - g.cam.x;
      if (sx > W || sx + pl.w < 0) continue;
      var sy = pl.y;

      if (pl.solid) {
        ctx.fillStyle = bodyDark;
        ctx.fillRect(sx, sy, pl.w, pl.h);
        ctx.fillStyle = body;
        ctx.fillRect(sx, sy + 5, pl.w, pl.h - 5);
        ctx.fillStyle = topColor;
        ctx.fillRect(sx, sy, pl.w, 5);
        ctx.fillStyle = topLight;
        for (var gx = 0; gx < pl.w; gx += 7) {
          var gh = 2 + ((gx / 7) % 3);
          ctx.fillRect(sx + gx, sy - gh + 1, 2, gh);
        }
        // 小花 / 亮片
        if (theme === "meadow" || theme === "forest") {
          for (var fl = 0; fl < pl.w; fl += 43) {
            ctx.fillStyle = fl % 2 ? "#ffe9a3" : "#ff9fb1";
            ctx.fillRect(sx + fl + 9, sy - 2, 1, 1);
          }
        }
        if (theme === "throne") {
          ctx.fillStyle = "rgba(36,26,58,0.75)";
          for (var cr = 0; cr < pl.w; cr += 57) {
            ctx.fillRect(sx + cr + 12, sy + 9, 9, 1);
            ctx.fillRect(sx + cr + 21, sy + 10, 1, 4);
            ctx.fillRect(sx + cr + 22, sy + 14, 6, 1);
            ctx.fillRect(sx + cr + 33, sy + 18, 4, 1);
          }
        }
      } else {
        // 单向平台
        ctx.fillStyle = bodyDark;
        ctx.fillRect(sx, sy + 4, pl.w, pl.h);
        ctx.fillStyle = body;
        ctx.fillRect(sx, sy + 2, pl.w, pl.h - 2);
        ctx.fillStyle = topColor;
        ctx.fillRect(sx, sy, pl.w, 4);
        ctx.fillStyle = topLight;
        ctx.fillRect(sx + 2, sy, pl.w - 4, 1);
        if (theme === "cloud") {
          // 云朵蓬松边缘
          ctx.fillStyle = "#f6f1e7";
          for (var cb = 0; cb < pl.w; cb += 12) {
            ctx.fillRect(sx + cb, sy + pl.h, 8, 2);
          }
        } else {
          ctx.fillStyle = topLight;
          for (var tg = 0; tg < pl.w; tg += 9) {
            ctx.fillRect(sx + tg, sy + 1, 2, 1);
          }
        }
      }
    }
  }

  function drawPickups() {
    for (var i = 0; i < g.pickups.length; i++) {
      var s = g.pickups[i];
      var sx = s.x - g.cam.x;
      if (sx < -20 || sx > W + 20) continue;
      var bob = Math.sin(s.phase) * 3;
      drawStarShape(sx, s.y + bob, 1, "#ffe9a3", 0.9);
    }
  }

  function drawStarShape(cx, cy, size, color, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha === undefined ? 1 : alpha;
    ctx.fillStyle = color;
    var s = size;
    ctx.fillRect(cx - 0.5 * s, cy - 4 * s, 1 * s, 8 * s);
    ctx.fillRect(cx - 4 * s, cy - 0.5 * s, 8 * s, 1 * s);
    ctx.fillRect(cx - 2 * s, cy - 2 * s, 4 * s, 4 * s);
    ctx.globalAlpha = (alpha === undefined ? 1 : alpha) * 0.35;
    ctx.fillRect(cx - 6 * s, cy - 0.5 * s, 12 * s, 1 * s);
    ctx.fillRect(cx - 0.5 * s, cy - 6 * s, 1 * s, 12 * s);
    ctx.restore();
  }

  function drawFlowers() {
    for (var i = 0; i < g.flowers.length; i++) {
      var f = g.flowers[i];
      if (f.taken) continue;
      var sx = f.x - g.cam.x;
      if (sx < -24 || sx > W + 24) continue;
      var y = f.y + Math.sin(f.phase * 2) * 2.5;
      var grd = ctx.createRadialGradient(sx, y, 1, sx, y, 16);
      grd.addColorStop(0, "rgba(255,159,177,0.30)");
      grd.addColorStop(1, "rgba(255,159,177,0)");
      ctx.fillStyle = grd;
      ctx.fillRect(sx - 16, y - 16, 32, 32);
      ctx.globalAlpha = 0.55;
      drawStarShape(sx + Math.cos(f.phase * 1.3) * 9, y + Math.sin(f.phase * 1.3) * 7, 0.5, "#ffe9a3", 0.8);
      ctx.globalAlpha = 1;
      DG.Art.draw(ctx, "flower", sx - 5, y - 5, { frame: Math.floor(f.phase * 2.2) % 2 });
    }
  }

  function drawSwordPickup() {
    if (!g.sword || g.sword.taken) return;
    var sx = g.sword.x - g.cam.x;
    if (sx < -40 || sx > W + 40) return;
    var sy = g.sword.y + Math.sin(g.sword.phase * 2) * 2;
    var beam = ctx.createLinearGradient(0, 34, 0, 224);
    beam.addColorStop(0, "rgba(255,233,163,0)");
    beam.addColorStop(0.45, "rgba(255,233,163," + (0.16 + 0.05 * Math.sin(g.time * 3)) + ")");
    beam.addColorStop(1, "rgba(255,233,163,0)");
    ctx.fillStyle = beam;
    ctx.fillRect(sx - 17, 34, 34, 190);
    var grd = ctx.createRadialGradient(sx, sy, 2, sx, sy, 30);
    grd.addColorStop(0, "rgba(255,246,216,0.5)");
    grd.addColorStop(1, "rgba(255,246,216,0)");
    ctx.fillStyle = grd;
    ctx.fillRect(sx - 30, sy - 30, 60, 60);
    DG.Art.draw(ctx, "sword", sx - 9, sy - 20, { frame: 0, scale: 2 });
    ctx.save();
    ctx.globalAlpha = 0.7;
    drawStarShape(sx + Math.cos(g.time * 1.6) * 12, sy + Math.sin(g.time * 1.6) * 8, 0.7, "#ffe9a3", 0.9);
    ctx.restore();
  }

  function drawEnemies() {
    for (var i = 0; i < g.enemies.length; i++) {
      var e = g.enemies[i];
      var sx = e.x - g.cam.x;
      if (sx < -60 || sx > W + 60) continue;

      // 影子
      if (e.type === "slime" || e.type === "elite" || e.type === "guard") {
        ctx.save();
        ctx.globalAlpha = 0.28;
        ctx.fillStyle = "#000000";
        ctx.beginPath();
        ctx.ellipse(sx + e.w / 2, 222, e.w * 0.6, 3, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      var name = e.type;
      var frame = 0;
      var bob = 0;
      if (name === "slime") {
        frame = e.onGround ? (e.timer > 1.8 ? 1 : 0) : 2;
        if (e.state === "jump") frame = 2;
      } else if (name === "moth") {
        frame = Math.floor(e.anim * 8) % 2;
        if (e.state === "windup") frame = 0;
      } else if (name === "puff") {
        frame = e.state === "fire" ? 1 : 0;
      } else if (name === "elite") {
        if (e.state === "windup") frame = 2;
        else if (e.state === "swing") frame = 3;
        else if (e.state === "walk") frame = Math.floor(e.anim * 6) % 2;
        else frame = 0;
      } else if (name === "guard") {
        if (e.state === "bashWind" || e.state === "fanWind" || e.state === "slamWind") frame = 2;
        else if (e.state === "bash") frame = 3;
        else if (Math.abs(e.vx) > 10) frame = 1;
        else frame = 0;
      }

      if (name === "guard") {
        var gsp = DG.Art.size("guard");
        var gdx = sx + (e.w - gsp.w * 2) / 2;
        var gdy = e.y + e.h - gsp.h * 2;
        DG.Art.draw(ctx, "guard", gdx, gdy, {
          frame: frame,
          flipX: e.facing < 0,
          flash: e.flash > 0,
          scale: 2
        });
        // 起手时的金色盾光
        if (e.state === "bashWind" || e.state === "fanWind" || e.state === "slamWind") {
          ctx.save();
          ctx.globalAlpha = 0.35 + 0.2 * Math.sin(g.time * 22);
          ctx.fillStyle = "#ffc857";
          var sdx = sx + (e.facing > 0 ? e.w - 6 : 2);
          ctx.fillRect(sdx - 2, e.y + 6, 6, 20);
          ctx.restore();
        }
        // 小 Boss 血条
        var bw = 46, bh = 5;
        var bx = sx + e.w / 2 - bw / 2;
        var by = e.y - 20;
        ctx.save();
        ctx.fillStyle = "rgba(16,21,49,0.9)";
        ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
        ctx.fillStyle = "#241a3a";
        ctx.fillRect(bx, by, bw, bh);
        ctx.fillStyle = e.enraged ? "#ffc857" : "#ff9fb1";
        ctx.fillRect(bx, by, bw * Math.max(0, e.hp / e.maxHp), bh);
        ctx.restore();
      } else {
        var sp = DG.Art.size(name);
        var dx = sx + (e.w - sp.w) / 2;
        var dy = e.y + e.h - sp.h;
        var flash = e.flash > 0;
        DG.Art.draw(ctx, name, dx, dy, {
          frame: frame,
          flipX: e.facing < 0 && name !== "moth",
          flash: flash,
          bob: bob
        });

        // 精英举剑预警/挥砍
        if (name === "elite") {
          drawEliteSword(e, sx);
        }
      }
      // 蛾俯冲预警
      if (name === "moth" && e.state === "windup") {
        ctx.save();
        ctx.globalAlpha = 0.35 + 0.25 * Math.sin(g.time * 30);
        ctx.strokeStyle = "#ff6b6b";
        ctx.beginPath();
        ctx.arc(sx + e.w / 2, e.y + e.h / 2, 12, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  function drawEliteSword(e, sx) {
    var dir = e.facing >= 0 ? 1 : -1;
    var hx = sx + (dir > 0 ? e.w - 2 : 2);
    var hy = e.y + 12;
    ctx.save();
    ctx.translate(hx, hy);
    if (e.state === "windup") {
      ctx.rotate(dir * -0.9);
      ctx.fillStyle = "rgba(255,107,107,0.5)";
      ctx.fillRect(0, -2, 26 * dir, 4);
    } else if (e.state === "swing") {
      ctx.rotate(dir * 0.5);
      ctx.fillStyle = "rgba(255,233,163,0.65)";
      ctx.fillRect(0, -2, 30 * dir, 4);
    } else {
      ctx.rotate(dir * 0.2);
    }
    ctx.fillStyle = "#d8d2e8";
    ctx.fillRect(0, -1, 22 * dir, 2);
    ctx.fillStyle = "#8a8fa8";
    ctx.fillRect(6 * dir, -3, 2, 6);
    ctx.restore();
  }

  function drawCompanion() {
    var c = g.comp;
    if (!c) return;
    var sx = c.x - g.cam.x;
    if (sx < -40 || sx > W + 40) return;

    // 影子
    ctx.save();
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.ellipse(sx + 8, 222, 8, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 守护光环
    if (c.guardian) {
      var pr = 14 + Math.sin(g.time * 2) * 2;
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.strokeStyle = DG.COLORS.gold;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(sx + 8, c.y + 14, pr, pr * 0.55, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 0.12;
      ctx.fillStyle = DG.COLORS.gold;
      ctx.fill();
      ctx.restore();
    }

    var frame = 0;
    if (c.state === "dash") frame = 2;
    else if (c.fireAnim > 0) frame = 1;
    var bob = Math.round(Math.sin(c.anim * 2.2) * 1.2);
    DG.Art.draw(ctx, "companion", sx, c.y + bob, {
      frame: frame, flipX: c.facing < 0
    });

    // 星杖
    var dir = c.facing >= 0 ? -1 : 1;
    var hx = sx + (c.facing >= 0 ? 12 : 4);
    var hy = c.y + 12 + bob;
    ctx.save();
    ctx.fillStyle = "#8a6b3f";
    ctx.fillRect(hx, hy - 14, 2, 16);
    ctx.fillStyle = "#5b4525";
    ctx.fillRect(hx, hy - 14, 1, 16);
    var glow = c.fireAnim > 0 ? 1 : 0.65;
    ctx.globalAlpha = glow;
    drawStarShape(hx + 1, hy - 16, 1, c.guardian ? "#ffc857" : "#ffe9a3", 1);
    ctx.restore();
  }

  function drawPlayer() {
    var p = g.player;
    if (!p) return;
    var sx = p.x - g.cam.x - 1;
    if (sx < -40 || sx > W + 40) return;

    // 影子
    if (p.onGround) {
      ctx.save();
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = "#000";
      ctx.beginPath();
      ctx.ellipse(p.x - g.cam.x + p.w / 2, 222, 8, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    var frame = 0;
    if (p.dead) frame = 7;
    else if (!p.onGround) frame = p.vy < 0 ? 5 : 6;
    else if (Math.abs(p.vx) > 20) frame = 1 + Math.floor(p.anim * 10) % 4;
    else frame = 0;

    var bob = 0;
    if (frame === 0) bob = Math.round(Math.sin(p.anim * 3) * 0.8);
    var squash = p.landTimer > 0 ? 1 : 0;

    var alpha = 1;
    if (p.invulnTimer > 0 && !p.dead) {
      alpha = (Math.floor(g.time * 18) % 2) ? 0.35 : 1;
    }

    if (p.hasWings || g.wingAppearT > 0) drawWings(p, sx, p.y + bob);

    ctx.save();
    if (squash) {
      ctx.translate(0, 1);
    }
    DG.Art.draw(ctx, "player", sx, p.y + bob + squash, {
      frame: frame, flipX: p.facing < 0, alpha: alpha
    });
    ctx.restore();

    if (g.run.hasSword && !p.dead) drawHeldSword(p, sx, bob);

    if (p.hasWings) {
      var hy = p.y + bob - 6 + Math.sin(g.time * 2.2) * 0.8;
      ctx.save();
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = "#ffe9a3";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(sx + 8, hy, 6, 2, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 0.2;
      ctx.fillStyle = "#ffe9a3";
      ctx.fill();
      ctx.restore();
    }

    // 攻击月光弧 / 第三下的月环
    if (p.attackTimer > 0 && p.attackTimer <= C.player.attackActive) {
      if (p.finisher) drawFinisherArc(p);
      else drawAttackArc(p);
    }
  }

  function drawWings(p, sx, y) {
    if (!p.hasWings && !(g.wingAppearT > 0)) return;
    var flying = p.flying > 0;
    var appear = g.wingAppearT > 0 ? Math.min(1, 1 - g.wingAppearT / 1.2) : 1;
    var glow = g.wingAppearT > 0 ? Math.max(0, 1 - Math.abs(0.5 - appear) * 2) : 0;
    var len = (flying || g.wingAppearT > 0) ? 16 : 9;
    var flap = Math.sin(g.time * (flying ? 16 : 2.6)) * (flying ? 2 : 1);
    var lx = sx - len;
    var rx = sx + 16;
    ctx.save();
    ctx.globalAlpha = (p.hasWings ? 0.85 : 0.5) + glow * 0.15;

    if (glow > 0) {
      var gw = ctx.createRadialGradient(sx + 8, y + 12, 2, sx + 8, y + 12, 36);
      gw.addColorStop(0, "rgba(255,233,163," + (0.32 * glow) + ")");
      gw.addColorStop(1, "rgba(255,233,163,0)");
      ctx.fillStyle = gw;
      ctx.fillRect(sx - 30, y - 24, 76, 76);
    }

    // 左翼
    ctx.fillStyle = "#ff9fb1";
    ctx.fillRect(lx, y + 8 + flap, len, 2);
    ctx.fillRect(lx + 3, y + 11 + flap, len - 3, 2);
    ctx.fillRect(lx + 6, y + 14 + flap, len - 6, 2);
    if (flying) {
      ctx.fillRect(lx - 3, y + 6 + flap, 4, 2);
      ctx.fillRect(lx - 4, y + 10 + flap, 5, 2);
    }
    // 右翼
    ctx.fillRect(rx, y + 8 - flap, len, 2);
    ctx.fillRect(rx, y + 11 - flap, len - 3, 2);
    ctx.fillRect(rx, y + 14 - flap, len - 6, 2);
    if (flying) {
      ctx.fillRect(rx + len - 1, y + 6 - flap, 4, 2);
      ctx.fillRect(rx + len - 1, y + 10 - flap, 5, 2);
    }
    // 薄荷色羽脉
    ctx.fillStyle = "#c4f5e9";
    ctx.fillRect(lx + 2, y + 8 + flap, len - 4, 1);
    ctx.fillRect(rx + 2, y + 8 - flap, len - 4, 1);
    ctx.restore();
  }

  function drawHeldSword(p, sx, bob) {
    var dir = p.facing;
    var hx = sx + (dir > 0 ? 12 : 2);
    var hy = p.y + 10 + bob;
    ctx.save();
    ctx.translate(hx, hy);
    ctx.scale(dir, 1);
    ctx.rotate(p.attackTimer > 0 ? -0.35 : 0.1);
    ctx.fillStyle = "#241a3a";
    ctx.fillRect(-2, -3, 4, 7);
    ctx.fillStyle = "#241a3a";
    ctx.fillRect(0, -2, 16, 5);
    ctx.fillStyle = "#ffc857";
    ctx.fillRect(0, -1, 15, 3);
    ctx.fillStyle = "#fff6d8";
    ctx.fillRect(1, -1, 13, 1);
    ctx.restore();
  }

  function drawAttackArc(p) {
    var dir = p.facing;
    var has = !!g.run.hasSword;
    var cx = p.x - g.cam.x + p.w / 2 + dir * (has ? 10 : 8);
    var cy = p.y + 12;
    var k = 1 - p.attackTimer / C.player.attackActive;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(dir, 1);
    ctx.globalAlpha = 0.8 * (1 - k * 0.4);
    ctx.strokeStyle = has ? "#fff6d8" : "#ffe9a3";
    ctx.lineWidth = has ? 4 : 3;
    ctx.beginPath();
    ctx.arc(0, 0, (has ? 21 : 17) + k * 3, -1.2, 0.75);
    ctx.stroke();
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = has ? "#ffc857" : "#ffffff";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, (has ? 18 : 15) + k * 3, -1.0, 0.55);
    ctx.stroke();
    ctx.restore();
  }

  function drawFinisherArc(p) {
    var cx = p.x - g.cam.x + p.w / 2;
    var cy = p.y + 12;
    var k = 1 - p.attackTimer / C.player.attackActive;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalAlpha = 0.8 * (1 - k * 0.45);
    ctx.strokeStyle = "#ffe9a3";
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 21 + k * 7, -1.35, 1.35); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 21 + k * 7, Math.PI - 1.35, Math.PI + 1.35); ctx.stroke();
    ctx.globalAlpha = 0.55 * (1 - k * 0.45);
    ctx.strokeStyle = "#ff9fb1";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(0, 0, 16 + k * 7, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  function drawBoss() {
    var b = g.boss;
    if (!b || !b.active) return;
    var alpha = b.alpha === undefined ? 1 : b.alpha;
    if (alpha <= 0.01) return;
    var sc = b.scale || 1;
    var sx = b.x - g.cam.x;

    // 灰雾
    ctx.save();
    ctx.globalAlpha = (0.14 + 0.05 * Math.sin(g.time * 1.5)) * alpha;
    ctx.fillStyle = "#8d8aa0";
    ctx.beginPath();
    ctx.ellipse(sx, b.y + 40 * sc, 52 * sc, 26 * sc, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    var frame = 0;
    if (b.cast > 0) frame = 2;
    else if (b.flash > 0) frame = 1;

    DG.Art.drawBoss(ctx, sx, b.y, {
      frame: frame,
      flash: b.flash > 0,
      alpha: alpha,
      scale: sc
    });

    // 眼睛余晖
    if (b.state !== "dying") {
      ctx.save();
      ctx.globalAlpha = (0.16 + 0.08 * Math.sin(g.time * 3)) * alpha;
      ctx.fillStyle = "#ffd76b";
      ctx.fillRect(sx - 12 * sc, b.y + 16 * sc, 8 * sc, 4 * sc);
      ctx.fillRect(sx + 4 * sc, b.y + 16 * sc, 8 * sc, 4 * sc);
      ctx.restore();
    }

    // 巨大形态：缓慢旋转的记忆碎片与光环
    if (b.stage === 2) {
      ctx.save();
      var ringR = (56 + Math.sin(g.time * 1.6) * 4) * sc;
      ctx.globalAlpha = 0.13 * alpha;
      ctx.strokeStyle = "#ff9fb1";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, b.y + 46 * sc, ringR, 0, Math.PI * 2);
      ctx.stroke();
      for (var i2 = 0; i2 < 6; i2++) {
        var ang = g.time * 0.9 + i2 * Math.PI / 3;
        var px2 = sx + Math.cos(ang) * 56 * sc;
        var py2 = b.y + 44 * sc + Math.sin(ang) * 24 * sc;
        ctx.globalAlpha = 0.75 * alpha;
        ctx.fillStyle = ["#ff9fb1", "#8fe3d0", "#ffe9a3"][i2 % 3];
        ctx.fillRect(Math.round(px2), Math.round(py2), 2, 2);
      }
      ctx.restore();
    }

    // 阶段切换的环形冲击波（无伤害）
    if (b.state === "phaseChange") {
      var kk = 1 - Math.max(0, b.timer) / 0.8;
      ctx.save();
      ctx.globalAlpha = 0.55 * (1 - kk);
      ctx.strokeStyle = "#ffe9a3";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, b.y + 30, 18 + kk * 120, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 0.25 * (1 - kk);
      ctx.strokeStyle = "#ff9fb1";
      ctx.beginPath();
      ctx.arc(sx, b.y + 30, 8 + kk * 90, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 三阶段：斗篷上不断掉落彩色记忆碎片
    if (b.stage === 1 && b.phase === 3 && b.state !== "dying") {
      ctx.save();
      for (var i = 0; i < 7; i++) {
        var t = g.time * 0.8 + i * 1.7;
        var px = sx + Math.sin(t * 1.3 + i) * 34;
        var py = b.y + 8 + ((g.time * 20 + i * 11) % 52);
        ctx.globalAlpha = 0.55 * alpha;
        ctx.fillStyle = ["#ff9fb1", "#8fe3d0", "#ffe9a3"][i % 3];
        ctx.fillRect(Math.round(px), Math.round(py), 2, 2);
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }
  }

  function drawProjectiles() {
    for (var i = 0; i < g.projectiles.length; i++) {
      var pr = g.projectiles[i];
      var sx = pr.x - g.cam.x;
      if (sx < -20 || sx > W + 20) continue;

      if (pr.kind === "pillar") {
        var pa = Math.min(1, pr.life / 0.7);
        ctx.save();
        var pg = ctx.createLinearGradient(0, 26, 0, 226);
        pg.addColorStop(0, "rgba(255,233,163,0)");
        pg.addColorStop(0.12, "rgba(255,233,163," + (0.5 * pa) + ")");
        pg.addColorStop(0.85, "rgba(255,159,177," + (0.7 * pa) + ")");
        pg.addColorStop(1, "rgba(255,159,177,0)");
        ctx.fillStyle = pg;
        ctx.fillRect(sx - 14, 26, 28, 200);
        ctx.globalAlpha = 0.9 * pa;
        ctx.fillStyle = "#fff6d8";
        ctx.fillRect(sx - 3, 30, 6, 194);
        ctx.restore();
      } else if (pr.kind === "wave") {
        ctx.save();
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = "#a9a4b8";
        ctx.fillRect(sx - 8, 210, 16, 8);
        ctx.fillStyle = "#ff6b6b";
        ctx.fillRect(sx - 4, 208, 8, 2);
        ctx.globalAlpha = 0.25;
        ctx.fillStyle = "#a9a4b8";
        ctx.fillRect(sx - 14, 214, 28, 4);
        ctx.restore();
      } else if (pr.kind === "rain") {
        ctx.save();
        ctx.fillStyle = "#ff9fb1";
        ctx.fillRect(sx - 1, pr.y - 6, 2, 10);
        ctx.fillStyle = "#ffe9a3";
        ctx.fillRect(sx - 2, pr.y - 2, 4, 4);
        ctx.restore();
      } else if (pr.kind === "orb") {
        ctx.save();
        ctx.fillStyle = "#4b3f8f";
        ctx.beginPath(); ctx.arc(sx, pr.y, 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#ffe9a3";
        ctx.globalAlpha = 0.8;
        ctx.fillRect(sx - 1, pr.y - 1, 2, 2);
        ctx.restore();
      } else if (pr.kind === "holywave") {
        ctx.save();
        ctx.translate(sx, pr.y);
        ctx.scale(pr.vx >= 0 ? 1 : -1, 1);
        ctx.globalAlpha = 0.95;
        ctx.strokeStyle = "#ffc857";
        ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(0, 0, 13, -1.2, 1.2); ctx.stroke();
        ctx.strokeStyle = "#fff6d8";
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 0, 12, -1.0, 1.0); ctx.stroke();
        ctx.restore();
      } else if (pr.kind === "moonwave") {
        ctx.save();
        ctx.translate(sx, pr.y);
        ctx.scale(pr.vx >= 0 ? 1 : -1, 1);
        ctx.globalAlpha = 0.85;
        ctx.strokeStyle = "#ffe9a3";
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, 0, 10, -1.1, 1.1); ctx.stroke();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(0, 0, 8, -0.9, 0.9); ctx.stroke();
        ctx.restore();
      } else if (pr.kind === "fog") {
        ctx.save();
        ctx.globalAlpha = 0.8;
        ctx.fillStyle = "#8d8aa0";
        ctx.beginPath(); ctx.arc(sx, pr.y, 6, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 0.4;
        ctx.fillStyle = "#c9c4d8";
        ctx.beginPath(); ctx.arc(sx - 1, pr.y - 1, 3, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else {
        // 星光弹
        var col = pr.kind === "goldStar" ? "#ffc857" : "#8fe3d0";
        drawStarShape(sx, pr.y, 1, col, 0.95);
        ctx.save();
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = "#ffe9a3";
        ctx.fillRect(sx - 1, pr.y - 1, 2, 2);
        ctx.restore();
      }
    }
  }

  function drawParticles() {
    for (var i = 0; i < g.particles.length; i++) {
      var p = g.particles[i];
      var a = Math.max(0, Math.min(1, p.life / Math.max(0.01, p.maxLife)));
      var sx = p.x - g.cam.x;
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(sx), Math.round(p.y), p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawDuoFx() {
    if (!g.duoFx || !g.player) return;
    var k = g.duoFx.t / g.duoFx.dur;
    var px = g.player.x + g.player.w / 2 - g.cam.x;
    var py = g.player.y + 12;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - k) * 0.85;
    ctx.strokeStyle = "#ffe9a3";
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(px, py, 16 + k * 330, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = Math.max(0, 1 - k) * 0.55;
    ctx.strokeStyle = "#ff9fb1";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(px, py, 6 + k * 250, 0, Math.PI * 2); ctx.stroke();

    ctx.globalAlpha = Math.max(0, 1 - k) * 0.3;
    var grd = ctx.createLinearGradient(0, py - 14, 0, py + 14);
    grd.addColorStop(0, "rgba(255,233,163,0)");
    grd.addColorStop(0.5, "rgba(255,233,163,0.95)");
    grd.addColorStop(1, "rgba(255,233,163,0)");
    ctx.fillStyle = grd;
    ctx.fillRect(0, py - 14, W, 28);
    ctx.restore();
  }

  function drawFinisherFx() {
    var f = g.finisher;
    if (!f || !g.player || !g.comp) return;
    var p = g.player, c = g.comp;
    var px = p.x + p.w / 2 - g.cam.x;
    var py = p.y + 12;
    var cx = c.x + c.w / 2 - g.cam.x;
    var cy = c.y + 12;

    // 蓄力光
    var ch = f.t < 2.2 ? Math.min(1, Math.max(0, (f.t - 0.9) / 1.3)) : 1;
    if (ch > 0) {
      var g1 = ctx.createRadialGradient(px, py, 2, px, py, 24 + 14 * ch);
      g1.addColorStop(0, "rgba(255,233,163," + (0.30 * ch) + ")");
      g1.addColorStop(1, "rgba(255,233,163,0)");
      ctx.fillStyle = g1;
      ctx.fillRect(px - 44, py - 44, 88, 88);
      var g2 = ctx.createRadialGradient(cx, cy, 2, cx, cy, 22 + 14 * ch);
      g2.addColorStop(0, "rgba(143,227,208," + (0.30 * ch) + ")");
      g2.addColorStop(1, "rgba(143,227,208,0)");
      ctx.fillStyle = g2;
      ctx.fillRect(cx - 44, cy - 44, 88, 88);
    }

    // 剑气与星星
    for (var i = 0; i < f.shots.length; i++) {
      var s = f.shots[i];
      var k = Math.min(1, s.t / s.life);
      var x = U.lerp(s.sx, s.tx, k);
      var y = U.lerp(s.sy, s.ty, k) - Math.sin(k * Math.PI) * 10;
      if (s.kind === "qi") {
        var ang = Math.atan2(s.ty - s.sy, s.tx - s.sx);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(ang);
        ctx.globalAlpha = 0.92;
        ctx.strokeStyle = "#ffe9a3";
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, 0, 7, -1.2, 1.2); ctx.stroke();
        ctx.strokeStyle = "#fff6d8";
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(0, 0, 5, -1.0, 1.0); ctx.stroke();
        ctx.restore();
      } else {
        drawStarShape(x, y, 0.9, "#8fe3d0", 0.95);
        ctx.save();
        ctx.globalAlpha = 0.4;
        ctx.fillStyle = "#ffe9a3";
        ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2);
        ctx.restore();
      }
    }
  }

  function drawVictoryCake() {
    var v = g.victory;
    if (!v) return;
    var x = W / 2 - 48;
    var y = v.cakeY;
    // 天空的金色光缝（柔和光晕 + 细缝）
    ctx.save();
    var glow = ctx.createRadialGradient(W / 2, 4, 2, W / 2, 4, 135);
    glow.addColorStop(0, "rgba(255,244,200," + (0.55 * v.skyCrack) + ")");
    glow.addColorStop(0.3, "rgba(255,233,163," + (0.18 * v.skyCrack) + ")");
    glow.addColorStop(1, "rgba(255,233,163,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(W / 2 - 140, 0, 280, 170);

    var grd = ctx.createLinearGradient(W / 2, 0, W / 2, 130);
    grd.addColorStop(0, "rgba(255,250,224," + (0.75 * v.skyCrack) + ")");
    grd.addColorStop(0.65, "rgba(255,233,163," + (0.15 * v.skyCrack) + ")");
    grd.addColorStop(1, "rgba(255,233,163,0)");
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 3, 0);
    ctx.lineTo(W / 2 + 3, 0);
    ctx.lineTo(W / 2 + 17, 122);
    ctx.lineTo(W / 2 - 17, 122);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    DG.Art.drawCake(ctx, x, y, 1, {
      candleCount: C.candleCount,
      time: g.time,
      alpha: v.cakeAlpha
    });
  }

  function drawOverlays() {
    // 闪屏
    if (g.flashT > 0 && g.flashDur > 0) {
      // 减少动态效果时，把闪屏压到很轻
      ctx.globalAlpha = Math.min(1, g.flashT / g.flashDur) * (U.reducedMotion ? 0.16 : 0.9);
      ctx.fillStyle = g.flashColor;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
    // 最后的合击：时停电影感
    if (g.state === "finisher") {
      ctx.fillStyle = "rgba(0,0,0,0.62)";
      ctx.fillRect(0, 0, W, 10);
      ctx.fillRect(0, H - 10, W, 10);
      var fv = ctx.createRadialGradient(W / 2, H / 2, 60, W / 2, H / 2, 300);
      fv.addColorStop(0, "rgba(0,0,0,0)");
      fv.addColorStop(1, "rgba(4,6,14,0.4)");
      ctx.fillStyle = fv;
      ctx.fillRect(0, 0, W, H);
    }

    // 死亡时的聚光暗角
    if (g.state === "dead" && g.player) {
      var zd = g.camZoom || 1;
      var psx = g.player.x + g.player.w / 2 - g.cam.x;
      var psy = g.player.y + 12;
      if (zd > 1.001) {
        var fz = getZoomFocus();
        psx = fz.x + (psx - fz.x) * zd;
        psy = fz.y + (psy - fz.y) * zd;
      }
      var vg = ctx.createRadialGradient(psx, psy, 14, psx, psy, 250);
      vg.addColorStop(0, "rgba(255,233,163,0.12)");
      vg.addColorStop(0.4, "rgba(11,16,38,0.04)");
      vg.addColorStop(1, "rgba(4,6,14,0.56)");
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, W, H);
      var gl = ctx.createRadialGradient(psx, psy, 3, psx, psy, 84);
      gl.addColorStop(0, "rgba(255,233,163,0.24)");
      gl.addColorStop(1, "rgba(255,233,163,0)");
      ctx.fillStyle = gl;
      ctx.fillRect(psx - 84, psy - 84, 168, 168);
    }
    // 转场黑幕
    if (g.fade.a > 0) {
      ctx.globalAlpha = g.fade.a;
      ctx.fillStyle = "#0b1026";
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
    // 暗角
    if (g.level && g.level.theme === "throne") {
      var vg = ctx.createRadialGradient(W / 2, H / 2, 90, W / 2, H / 2, 300);
      vg.addColorStop(0, "rgba(0,0,0,0)");
      vg.addColorStop(1, "rgba(0,0,0,0.45)");
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, W, H);
    }
    if (C.debug) {
      ctx.save();
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.fillRect(0, 0, 152, 46);
      ctx.fillStyle = "#8fe3d0";
      ctx.font = "10px monospace";
      ctx.fillText("FPS " + fps + "  E " + g.enemies.length + "  P " + g.projectiles.length, 6, 14);
      ctx.fillText("x " + Math.round(g.player.x) + " y " + Math.round(g.player.y), 6, 27);
      ctx.fillText("state " + g.state + "  ts " + g.timeScale.toFixed(2), 6, 40);
      ctx.restore();
    }
  }

  function drawDebugBoxes() {
    ctx.save();
    ctx.strokeStyle = "rgba(255,107,107,0.8)";
    ctx.lineWidth = 1;
    var cx = g.cam.x;
    ctx.strokeRect(g.player.x - cx, g.player.y, g.player.w, g.player.h);
    for (var i = 0; i < g.enemies.length; i++) {
      var e = g.enemies[i];
      ctx.strokeRect(e.x - cx, e.y, e.w, e.h);
    }
    if (g.boss) {
      var bs = g.boss.scale || 1;
      ctx.strokeRect(g.boss.x - 34 * bs - cx, g.boss.y + 4 * bs, 68 * bs, 60 * bs);
    }
    ctx.restore();
  }

  // ---------- 供外部 / 气泡使用的坐标 ----------
  function getZoomFocus() {
    var z = g.camZoom || 1;
    var p = g.player;
    var fx = W / 2, fy = H / 2;
    if (z > 1.001 && p) {
      fx = p.x + p.w / 2 - g.cam.x;
      fy = p.y + 12;
    }
    return { x: fx, y: fy };
  }

  function worldToScreen(wx, wy) {
    var s = 1;
    if (canvas && canvas.clientWidth) s = canvas.clientWidth / W;
    var cx = g ? g.cam.x : 0;
    var px = wx - cx, py = wy;
    var z = g ? (g.camZoom || 1) : 1;
    if (z > 1.001 && g && g.player) {
      var f = getZoomFocus();
      px = f.x + (px - f.x) * z;
      py = f.y + (py - f.y) * z;
    }
    return { x: px * s, y: py * s };
  }

  function getAnchor(speaker) {
    if (!g) return null;
    if (speaker === "boss" && g.boss) {
      return { x: g.boss.x, y: g.boss.y - 4 };
    }
    if (g.comp) {
      return { x: g.comp.x + 8, y: g.comp.y - 6 };
    }
    if (g.player) {
      return { x: g.player.x + 7, y: g.player.y - 6 };
    }
    return null;
  }

  function debugStart(levelIndex) {
    if (!active) return;
    var idx = Math.min(Math.max(0, levelIndex), DG.LEVELS.length - 1);
    if (idx > 0) {
      loadLevel(idx);
      g.state = "playing";
      g.inputLocked = false;
      g.fade.a = 0;
      g.fade.dir = 0;
    }
    if (DG.LEVELS[idx].isBoss) startBossIntro();
  }

  function getState() { return g; }
  function isActive() { return active; }

  return {
    init: init,
    startRun: startRun,
    stop: stop,
    tick: tick,
    pause: pause, resume: resume, togglePause: togglePause, isPaused: isPaused,
    startDeath: startDeath,
    onBossDefeated: onBossDefeated,
    startBossStage2: startBossStage2,
    startFinisher: startFinisher,
    onGuardDefeated: onGuardDefeated,
    unlockWings: unlockWings,
    onGuardEnraged: onGuardEnraged,
    onBossPhase: onBossPhase,
    notifyEnemyNear: notifyEnemyNear,
    notifyKill: notifyKill,
    updateHUD: updateHUD,
    addResonance: addResonance,
    useResonance: useResonance,
    shake: shake, hitstop: hitstop,
    startBossIntro: startBossIntro,
    worldToScreen: worldToScreen,
    getAnchor: getAnchor,
    getState: getState,
    debugStart: debugStart,
    isActive: isActive,
    input: {
      left: false, right: false, jump: false, attack: false, special: false,
      jumpPressed: false, attackPressed: false, specialPressed: false
    }
  };
})();
