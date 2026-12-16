// js/game/entities.js — 玩家、同伴、敌人、Boss、弹幕、粒子、星光
DG.Ent = (function () {
  var U = DG.U, C = DG.CONFIG;
  var nextId = 1;

  var ENEMY_SIZE = {
    slime: { w: 14, h: 13 },
    moth: { w: 18, h: 12 },
    puff: { w: 18, h: 18 },
    elite: { w: 20, h: 26 },
    guard: { w: 30, h: 40 }
  };

  function id() { return nextId++; }

  // ---------- 玩家 ----------
  function createPlayer(x, y) {
    return {
      id: id(), x: x, y: y, w: 14, h: 24,
      vx: 0, vy: 0, facing: 1,
      hp: C.player.maxHp, maxHp: C.player.maxHp,
      onGround: false, coyote: 0, jumpBuffer: 0,
      attackTimer: 0, attackCooldown: 0, hitSet: {},
      combo: 0, comboTimer: 0, finisher: false, stepTimer: 0,
      jumps: 0, hasWings: false, airFlight: C.player.wingTime, flying: 0, wingTrail: 0,
      hurtTimer: 0, invulnTimer: 0, landTimer: 0,
      anim: 0, dead: false, deadTimer: 0
    };
  }

  function box(p, x, y, w, h) { return { x: x, y: y, w: w, h: h }; }

  function playerHitbox(p) {
    var hb = box(p, p.x - 1, p.y + 4, p.w + 2, p.h - 4);
    return hb;
  }

  function updatePlayer(p, g, dt) {
    var P = C.player;
    var input = DG.Game.input;
    var locked = g.inputLocked;

    p.anim += dt;
    p.hurtTimer = Math.max(0, p.hurtTimer - dt);
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.attackCooldown = Math.max(0, p.attackCooldown - dt);
    p.attackTimer = Math.max(0, p.attackTimer - dt);
    p.landTimer = Math.max(0, p.landTimer - dt);
    p.comboTimer = Math.max(0, p.comboTimer - dt);
    if (p.comboTimer <= 0) p.combo = 0;

    if (p.dead) { p.deadTimer += dt; return; }

    // 水平移动
    var move = 0;
    if (!locked && p.hurtTimer <= 0) {
      if (input.left) move -= 1;
      if (input.right) move += 1;
    }
    if (move !== 0) {
      p.facing = move;
      var accel = p.onGround ? P.accelGround : P.accelAir;
      p.vx = U.approach(p.vx, move * P.speed, accel * dt);
    } else {
      var decel = p.onGround ? P.friction : P.accelAir * 0.5;
      p.vx = U.approach(p.vx, 0, decel * dt);
    }

    // 跳跃：地面起跳 + 第二段跳；复活后的翅膀是空中第三次按键
    if (p.onGround) p.jumps = 0;
    if (!locked && input.jumpPressed) p.jumpBuffer = P.jumpBuffer;
    p.jumpBuffer = Math.max(0, p.jumpBuffer - dt);
    if (p.onGround) p.coyote = P.coyoteTime;
    else p.coyote = Math.max(0, p.coyote - dt);
    if (!p.onGround && p.coyote <= 0 && p.jumps === 0) p.jumps = 1;

    if (p.jumpBuffer > 0) {
      if (p.onGround || p.coyote > 0) {
        p.vy = -P.jumpSpeed;
        p.onGround = false;
        p.coyote = 0;
        p.jumpBuffer = 0;
        p.jumps = 1;
        DG.Audio.sfx("jump");
        spawnParticles(g, p.x + p.w / 2, p.y + p.h, 4, {
          color: DG.COLORS.mint, speed: 40, life: 0.35, gravity: 120, size: 1
        });
      } else if (p.jumps < P.maxJumps) {
        p.vy = -P.doubleJumpSpeed;
        p.jumpBuffer = 0;
        p.jumps = P.maxJumps;
        DG.Audio.sfx("doubleJump");
        spawnParticles(g, p.x + p.w / 2, p.y + p.h, 10, {
          color: DG.COLORS.mint, speed: 85, life: 0.5, gravity: -20, size: 1
        });
        spawnParticles(g, p.x + p.w / 2, p.y + p.h, 5, {
          color: DG.COLORS.star, speed: 55, life: 0.55, gravity: -10, size: 1
        });
      }
    }
    // 轻点也能拿到完整的跳跃高度：不做激进的可变跳高，
    // 避免手机上「点一下跳不上去」的挫败。
    if (!input.jump && p.vy < -340 && p.flying <= 0) p.vy = -340;

    // 共鸣合击：独立按键 / 手机上的「合」按钮
    if (!locked && input.specialPressed && p.hurtTimer <= 0) {
      if (g.run.resonance >= C.resonance.max) DG.Game.useResonance();
    }

    // 普通攻击：三连击的第三下变成月环
    if (!locked && (input.attackPressed || input.attack) && p.hurtTimer <= 0 && p.attackCooldown <= 0) {
      var hasSword = !!g.run.hasSword;
      p.combo = (p.combo % 3) + 1;
      p.finisher = p.combo === 3;
      p.comboTimer = P.comboWindow;
      p.attackTimer = 0.05 + P.attackActive;
      p.attackCooldown = p.finisher ? 0.5 : (hasSword ? C.sword.cooldown : P.attackCooldown);
      p.hitSet = {};
      DG.Audio.sfx(hasSword ? "holySwing" : "attack");
      if (p.finisher) {
        DG.Game.shake(2, 0.12);
        spawnParticles(g, p.x + p.w / 2, p.y + 12, 10, {
          color: hasSword ? DG.COLORS.gold : DG.COLORS.rose,
          speed: 120, life: 0.5, gravity: 60, size: 1
        });
      }
      if (hasSword) spawnHolyWave(g, p, p.finisher);
      if (g.comp && g.comp.guardian) spawnGuardianWave(g, p);
    }

    // 攻击判定
    if (p.attackTimer > 0 && p.attackTimer <= P.attackActive) {
      var hasSword = !!g.run.hasSword;
      var reach = hasSword ? C.sword.reach : P.attackW;
      var atk;
      if (p.finisher) {
        var fw = hasSword ? p.w + 56 : p.w + 48;
        atk = box(p, p.x - (fw - p.w) / 2, p.y - 6, fw, P.finisherH);
      } else {
        var ax = p.facing > 0 ? p.x + p.w - 2 : p.x - reach + 2;
        atk = box(p, ax, p.y + 1, reach, P.attackH);
      }
      var dmg = p.finisher
        ? (hasSword ? C.sword.finisherDamage : P.finisherDamage)
        : (hasSword ? C.sword.damage : P.attackDamage);
      var i;
      for (i = 0; i < g.enemies.length; i++) {
        var e = g.enemies[i];
        if (e.dead || p.hitSet[e.id]) continue;
        if (U.aabb(atk, e)) {
          p.hitSet[e.id] = true;
          hitEnemy(e, g, dmg, p.x + p.w / 2, p.finisher ? C.resonance.finisherHit : undefined);
        }
      }
      if (g.boss && g.boss.active && !g.boss.dead && !p.hitSet.boss) {
        if (U.aabb(atk, bossRect(g.boss))) {
          p.hitSet.boss = true;
          hitBoss(g.boss, g, dmg, p.finisher ? C.resonance.finisherHit : undefined);
        }
      }
    }

    // 跑动时脚下的星尘
    if (p.onGround && Math.abs(p.vx) > 40) {
      p.stepTimer -= dt;
      if (p.stepTimer <= 0) {
        p.stepTimer = 0.18;
        spawnParticles(g, p.x + p.w / 2 + U.rand(-3, 3), p.y + p.h - 1, 1, {
          color: Math.random() < 0.5 ? DG.COLORS.rose : DG.COLORS.star,
          speed: 8, life: 0.5, gravity: -16, size: 1
        });
      }
    } else {
      p.stepTimer = 0.05;
    }

    // 物理：获得翅膀后，空中长按跳跃可以飞行；每次离地最多 2 秒，落地重置
    if (p.onGround) p.airFlight = P.wingTime;
    var flyingNow = p.hasWings && !p.onGround && input.jump &&
                    p.jumps >= P.maxJumps && p.airFlight > 0 &&
                    !locked && p.hurtTimer <= 0;
    p.flying = flyingNow ? 1 : 0;
    if (flyingNow) {
      p.airFlight = Math.max(0, p.airFlight - dt);
      p.vy = -72;
      p.wingTrail += dt;
      if (p.wingTrail > 0.06) {
        p.wingTrail = 0;
        spawnParticles(g, p.x + p.w / 2 + U.rand(-8, 8), p.y + p.h - 2, 1, {
          color: Math.random() < 0.5 ? DG.COLORS.rose : DG.COLORS.mint,
          speed: 12, life: 0.7, gravity: -18, size: 1
        });
      }
    } else {
      p.vy = Math.min(p.vy + P.gravity * dt, P.maxFallSpeed);
    }
    var wasAir = !p.onGround;
    moveAndCollide(p, g.level, dt);
    if (wasAir && p.onGround && p.vy === 0) {
      p.landTimer = 0.12;
      spawnParticles(g, p.x + p.w / 2, p.y + p.h, 4, {
        color: DG.COLORS.rose, speed: 55, life: 0.6, gravity: 70, lift: 24, size: 1
      });
    }

    // 边界
    p.x = U.clamp(p.x, 0, g.level.width - p.w);
  }

  function collidePlatforms(body, level, dt, isPlayer) {
    var plats = level.platforms;
    var i, pl;

    // 水平
    body.x += body.vx * dt;
    for (i = 0; i < plats.length; i++) {
      pl = plats[i];
      if (!pl.solid) continue;
      if (U.aabb(body, pl) && body.y + body.h > pl.y + 2) {
        if (body.vx > 0) body.x = pl.x - body.w;
        else if (body.vx < 0) body.x = pl.x + pl.w;
        body.vx = 0;
      }
    }

    // 垂直
    var prevBottom = body.y + body.h;
    body.y += body.vy * dt;
    body.onGround = false;
    for (i = 0; i < plats.length; i++) {
      pl = plats[i];
      if (!pl.solid && !pl.oneWay) continue;
      if (body.x + body.w <= pl.x || body.x >= pl.x + pl.w) continue;
      if (body.vy >= 0 && prevBottom <= pl.y + 2 && body.y + body.h >= pl.y && body.y + body.h <= pl.y + pl.h + 6) {
        body.y = pl.y - body.h;
        body.vy = 0;
        body.onGround = true;
      }
    }
    if (body.y + body.h > 270) {
      body.y = 270 - body.h;
      body.vy = 0;
      body.onGround = true;
    }
    if (body.y < 0) { body.y = 0; body.vy = Math.max(0, body.vy); }
  }

  function moveAndCollide(body, level, dt) {
    collidePlatforms(body, level, dt, true);
  }

  function hurtPlayer(p, g, dmg, fromX) {
    if (p.dead || p.invulnTimer > 0 || g.state === "dead") return false;
    p.hp -= dmg;
    p.invulnTimer = C.player.invulnAfterHit;
    p.hurtTimer = 0.3;
    p.combo = 0;
    p.comboTimer = 0;
    p.flying = 0;
    var dir = (p.x + p.w / 2 < fromX) ? -1 : 1;
    p.vx = dir * C.player.hurtKnockbackX;
    p.vy = -C.player.hurtKnockbackY;
    DG.Audio.sfx("hurt");
    DG.Game.shake(2, 0.15);
    spawnParticles(g, p.x + p.w / 2, p.y + p.h / 2, 7, {
      color: DG.COLORS.rose, speed: 90, life: 0.45, gravity: 220, size: 1
    });
    if (p.hp <= 0) {
      p.hp = 0;
      p.dead = true;
      p.deadTimer = 0;
      p.vx = 0;
      DG.Game.startDeath();
    }
    return true;
  }

  function healPlayer(p, amount) {
    p.hp = Math.min(p.maxHp, p.hp + amount);
  }

  // ---------- 同伴 ----------
  function createCompanion(x, y) {
    return {
      id: id(), x: x, y: y, w: 16, h: 24,
      facing: 1, fireTimer: 0.8, fireAnim: 0,
      guardian: false, anim: 0, bob: 0, state: "idle",
      dashT: 0, dashFrom: null
    };
  }

  function nearestTarget(g, px, py, range) {
    var best = null, bd = range * range, i;
    for (i = 0; i < g.enemies.length; i++) {
      var e = g.enemies[i];
      if (e.dead || !e.active) continue;
      var d = U.dist2(e.x + e.w / 2, e.y + e.h / 2, px, py);
      if (d < bd) { bd = d; best = e; }
    }
    if (g.boss && g.boss.active && !g.boss.dead) {
      var db = U.dist2(g.boss.x, g.boss.y + 30, px, py);
      if (db < bd) { bd = db; best = g.boss; }
    }
    return best;
  }

  function updateCompanion(c, g, dt) {
    var cfg = C.companion;
    var p = g.player;
    c.anim += dt;
    c.fireAnim = Math.max(0, c.fireAnim - dt);
    c.bob = Math.sin(c.anim * 2.2) * 1.6;

    if (c.state === "dash") {
      // 死亡演出：冲刺到玩家身边
      c.dashT -= dt;
      var k = 1 - Math.max(0, c.dashT / 0.3);
      c.x = U.lerp(c.dashFrom.x, p.x - 18, U.easeOut(k));
      c.y = U.lerp(c.dashFrom.y, p.y, U.easeOut(k));
      if (c.dashT <= 0) c.state = "idle";
      return;
    }

    var tx = p.x + p.w / 2 - p.facing * cfg.followDistance - c.w / 2;
    var ty = p.y - 4 + c.bob;
    var d = U.dist(c.x + c.w / 2, c.y + c.h / 2, p.x + p.w / 2, p.y + p.h / 2);

    if (d > cfg.teleportDistance) {
      c.x = p.x + p.w / 2 - p.facing * 24 - c.w / 2;
      c.y = p.y - 4;
      spawnParticles(g, c.x + c.w / 2, c.y + c.h / 2, 10, {
        color: DG.COLORS.star, speed: 60, life: 0.5, gravity: -20, size: 1
      });
    } else {
      var t = Math.min(1, cfg.followLerp * dt);
      c.x += (tx - c.x) * t;
      c.y += (ty - c.y) * t;
    }
    c.facing = p.facing;

    // 星尘
    if (Math.random() < dt * 12) {
      spawnParticles(g, c.x + c.w / 2 + U.rand(-4, 4), c.y + c.h - 2, 1, {
        color: c.guardian ? DG.COLORS.gold : DG.COLORS.mint,
        speed: 12, life: 0.9, gravity: -14, size: 1
      });
    }

    // 自动攻击
    c.fireTimer -= dt;
    if (c.fireTimer <= 0) {
      var target = nearestTarget(g, p.x + p.w / 2, p.y + p.h / 2, cfg.attackRange);
      if (target) {
        fireAlly(c, g, target);
        c.fireTimer = c.guardian ? cfg.guardian.fireInterval : cfg.fireInterval;
        c.fireAnim = 0.22;
        DG.Audio.sfx("shoot");
      } else {
        c.fireTimer = 0.15;
      }
    }

    // 守护模式治疗
    if (c.guardian && !p.dead) {
      var dd = U.dist(c.x + c.w / 2, c.y + c.h / 2, p.x + p.w / 2, p.y + p.h / 2);
      if (dd <= cfg.guardian.healRadius && p.hp < p.maxHp) {
        healPlayer(p, cfg.guardian.healPerSecond * dt);
        if (Math.random() < dt * 6) {
          spawnParticles(g, p.x + p.w / 2 + U.rand(-8, 8), p.y + U.rand(4, 20), 1, {
            color: DG.COLORS.mint, speed: 10, life: 0.8, gravity: -30, size: 1
          });
        }
      }
    }
  }

  function companionDash(c, p) {
    c.state = "dash";
    c.dashT = 0.3;
    c.dashFrom = { x: c.x, y: c.y };
    c.dashTarget = { x: p.x, y: p.y };
  }

  function targetCenter(t, g) {
    if (g && g.boss && t === g.boss) return { x: t.x, y: t.y + 30 * (t.scale || 1) };
    return { x: t.x + (t.w || 0) / 2, y: t.y + (t.h || 0) / 2 };
  }

  function fireAlly(c, g, target) {
    var sx = c.x + (c.facing > 0 ? 14 : 2);
    var sy = c.y + 8;
    var ctr = targetCenter(target, g);
    var ang = Math.atan2(ctr.y - sy, ctr.x - sx);
    var spd = C.companion.projectileSpeed;
    g.projectiles.push({
      id: id(), owner: "ally", kind: c.guardian ? "goldStar" : "star",
      x: sx, y: sy, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
      damage: c.guardian ? C.companion.guardian.projectileDamage : C.companion.projectileDamage,
      life: 2.2, radius: 5, target: target, turn: C.companion.projectileTurnRate,
      trail: 0
    });
  }

  function grantWings(p, g) {
    p.hasWings = true;
    p.airFlight = C.player.wingTime;
    g.run.hasWings = true;
    DG.Game.updateHUD();
  }

  function spawnHolyWave(g, p, big) {
    g.projectiles.push({
      id: id(), owner: "ally", kind: "holywave",
      x: p.x + (p.facing > 0 ? p.w + 2 : -10),
      y: p.y + 11,
      vx: p.facing * (big ? 330 : 300), vy: 0,
      damage: big ? C.sword.finisherWave : C.sword.waveDamage,
      life: 0.55, radius: 12, turn: 0, target: null, trail: 0
    });
  }

  function spawnGuardianWave(g, p) {
    g.projectiles.push({
      id: id(), owner: "ally", kind: "moonwave",
      x: p.x + (p.facing > 0 ? p.w + 2 : -8),
      y: p.y + 11,
      vx: p.facing * 260, vy: 0,
      damage: C.player.guardianWaveDamage,
      life: 0.8, radius: 9, turn: 0, target: null, trail: 0
    });
  }

  // ---------- 敌人 ----------
  function createEnemy(type, x, y) {
    var s = ENEMY_SIZE[type] || ENEMY_SIZE.slime;
    var conf = C.enemies[type];
    var e = {
      id: id(), type: type, x: x, y: y, w: s.w, h: s.h,
      vx: 0, vy: 0, facing: -1,
      hp: conf.hp, maxHp: conf.hp,
      active: false, state: "idle", timer: U.rand(0.6, 2.2),
      flash: 0, contactCd: 0, onGround: false,
      spawnX: x, spawnY: y, phase: U.rand(0, Math.PI * 2),
      attackTimer: 0, swingHit: false, dead: false, anim: 0,
      summoned: false
    };
    if (type === "guard") {
      e.active = true;
      e.arenaGuard = true;
      e.timer = 1.2;
      e.enraged = false;
    }
    return e;
  }

  function updateEnemy(e, g, dt) {
    var p = g.player;
    e.anim += dt;
    e.flash = Math.max(0, e.flash - dt);
    e.contactCd = Math.max(0, e.contactCd - dt);
    if (e.dead) return;

    var dx = p.x + p.w / 2 - (e.x + e.w / 2);
    var dy = p.y + p.h / 2 - (e.y + e.h / 2);
    var distToPlayer = Math.sqrt(dx * dx + dy * dy);
    var distSpawn = U.dist(e.x, e.y, e.spawnX, e.spawnY);

    if (!e.active) {
      if (distToPlayer < 280) {
        e.active = true;
        DG.Game.notifyEnemyNear();
      } else {
        return;
      }
    }
    if (distSpawn > 360 && !e.summoned && !e.arenaGuard) {
      // 回归出生点
      e.active = false;
      e.state = "idle";
      e.x = U.approach(e.x, e.spawnX, 90 * dt);
      e.y = U.approach(e.y, e.spawnY, 90 * dt);
      e.vx = 0; e.vy = 0;
      return;
    }

    if (e.type === "slime") updateSlime(e, g, dt, dx, dy);
    else if (e.type === "moth") updateMoth(e, g, dt, dx, dy);
    else if (e.type === "puff") updatePuff(e, g, dt, dx, dy);
    else if (e.type === "guard") updateGuard(e, g, dt, dx, dy, distToPlayer);
    else updateElite(e, g, dt, dx, dy, distToPlayer);

    // 接触伤害
    if (e.contactCd <= 0 && U.aabb(e, playerHitbox(p))) {
      var dmg = C.enemies[e.type].contactDamage;
      if (hurtPlayer(p, g, dmg, e.x + e.w / 2)) {
        e.contactCd = C.player.contactCooldown;
      }
    }
  }

  function groundMove(e, g, dt) {
    e.vy = Math.min(e.vy + 1200 * dt, 520);
    var prevBottom = e.y + e.h;
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    e.onGround = false;
    var plats = g.level.platforms;
    for (var i = 0; i < plats.length; i++) {
      var pl = plats[i];
      if (e.x + e.w <= pl.x || e.x >= pl.x + pl.w) continue;
      if (e.vy >= 0 && prevBottom <= pl.y + 3 && e.y + e.h >= pl.y && e.y + e.h <= pl.y + pl.h + 8) {
        e.y = pl.y - e.h;
        e.vy = 0;
        e.onGround = true;
      }
    }
    e.x = U.clamp(e.x, 0, g.level.width - e.w);
  }

  function updateSlime(e, g, dt, dx, dy) {
    var p = g.player;
    if (e.onGround) {
      e.vx = U.approach(e.vx, 0, 220 * dt);
      e.state = "idle";
      e.timer -= dt;
      if (e.timer <= 0) {
        var dir = dx >= 0 ? 1 : -1;
        e.vx = dir * 45;
        e.vy = -190;
        e.onGround = false;
        e.state = "jump";
        e.timer = 2.2;
        DG.Audio.sfx("jump");
      }
    } else {
      e.state = "jump";
    }
    e.facing = dx >= 0 ? 1 : -1;
    groundMove(e, g, dt);
  }

  function updateMoth(e, g, dt, dx, dy) {
    var p = g.player;
    e.timer -= dt;
    var baseY = e.spawnY + Math.sin(e.anim * 2 + e.phase) * 14;

    if (e.state === "float") {
      e.x += Math.sign(dx) * (Math.abs(dx) > 40 ? 26 : 0) * dt;
      e.y += (baseY - e.y) * Math.min(1, 3 * dt);
      e.facing = dx >= 0 ? 1 : -1;
      if (e.timer <= 0) {
        e.state = "windup";
        e.timer = 0.5;
      }
    } else if (e.state === "windup") {
      e.y += (baseY - 10 - e.y) * Math.min(1, 4 * dt);
      e.flash = 0.12;
      if (e.timer <= 0) {
        var tx = p.x + p.w / 2, ty = p.y + p.h / 2;
        var ang = Math.atan2(ty - (e.y + e.h / 2), tx - (e.x + e.w / 2));
        e.diveVX = Math.cos(ang) * 160;
        e.diveVY = Math.sin(ang) * 160;
        e.state = "dive";
        e.timer = 0.45;
      }
    } else if (e.state === "dive") {
      e.x += e.diveVX * dt;
      e.y += e.diveVY * dt;
      e.flash = 0.06;
      if (e.timer <= 0) {
        e.state = "float";
        e.timer = 3;
      }
    }
    e.x = U.clamp(e.x, 0, g.level.width - e.w);
    e.y = U.clamp(e.y, 16, 208);
  }

  function updatePuff(e, g, dt, dx, dy) {
    var p = g.player;
    e.timer -= dt;
    e.y += Math.sin(e.anim * 1.6 + e.phase) * 8 * dt;
    if (Math.abs(dx) > 48) {
      e.x += Math.sign(dx) * 25 * dt;
    }
    e.facing = dx >= 0 ? 1 : -1;
    e.x = U.clamp(e.x, 0, g.level.width - e.w);
    if (e.timer <= 0) {
      e.timer = 3.5;
      e.state = "fire";
      e.flash = 0.15;
      DG.Audio.sfx("shoot");
      var sx = e.x + e.w / 2, sy = e.y + e.h / 2;
      for (var i = -1; i <= 1; i++) {
        var ang = Math.atan2(p.y + p.h / 2 - sy, p.x + p.w / 2 - sx) + i * 0.28;
        g.projectiles.push({
          id: id(), owner: "enemy", kind: "orb",
          x: sx, y: sy,
          vx: Math.cos(ang) * 70, vy: Math.sin(ang) * 70,
          damage: C.enemies.puff.projectileDamage,
          life: 4, radius: 5, turn: 0.9, target: p
        });
      }
      // 开火姿态很快回落
      e.firePose = 0.25;
    }
    if (e.firePose > 0) e.firePose -= dt;
    else e.state = "idle";
  }

  function updateElite(e, g, dt, dx, dy, distToPlayer) {
    var p = g.player;
    var conf = C.enemies.elite;
    e.attackTimer = Math.max(0, e.attackTimer - dt);
    e.facing = dx >= 0 ? 1 : -1;

    if (e.state === "windup") {
      e.timer -= dt;
      e.flash = 0.1;
      e.vx = 0;
      if (e.timer <= 0) {
        e.state = "swing";
        e.timer = 0.2;
        e.swingHit = false;
        DG.Audio.sfx("attack");
      }
    } else if (e.state === "swing") {
      e.timer -= dt;
      if (!e.swingHit) {
        var ax = e.facing > 0 ? e.x + e.w : e.x - 34;
        var hit = box(e, ax, e.y + 6, 34, 22);
        if (U.aabb(hit, playerHitbox(p))) {
          if (hurtPlayer(p, g, conf.attackDamage, e.x + e.w / 2)) e.swingHit = true;
        }
      }
      if (e.timer <= 0) {
        e.state = "recover";
        e.timer = 1.0;
      }
    } else if (e.state === "recover") {
      e.timer -= dt;
      e.vx = 0;
      if (e.timer <= 0) e.state = "walk";
    } else {
      e.state = "walk";
      if (distToPlayer < 46 && e.attackTimer <= 0) {
        e.state = "windup";
        e.timer = 0.6;
        e.attackTimer = 1.8;
        e.vx = 0;
      } else if (distToPlayer < 400) {
        e.vx = e.facing * 55;
      } else {
        e.vx = 0;
      }
    }
    groundMove(e, g, dt);

    if (e.state === "windup") e.vx = 0;
  }

  function guardFan(e, g) {
    var p = g.player;
    var sx = e.x + e.w / 2, sy = e.y + 12;
    var n = e.enraged ? 7 : 5;
    var base = Math.atan2(p.y + p.h / 2 - sy, p.x + p.w / 2 - sx);
    for (var i = 0; i < n; i++) {
      var ang = base + (i - (n - 1) / 2) * 0.22;
      addEnemyProjectile(g, {
        kind: "orb", x: sx, y: sy,
        vx: Math.cos(ang) * 90, vy: Math.sin(ang) * 90,
        damage: C.boss.projectileDamage, life: 4,
        radius: 5, turn: 0.5, target: p
      });
    }
    DG.Audio.sfx("shoot");
  }

  function updateGuard(e, g, dt, dx, dy, dist) {
    var p = g.player;

    if (!e.enraged && e.hp <= e.maxHp * 0.5) {
      e.enraged = true;
      e.timer = 0.8;
      DG.Game.onGuardEnraged();
      DG.Game.shake(4, 0.3);
      spawnParticles(g, e.x + e.w / 2, e.y + e.h / 2, 20, {
        color: DG.COLORS.gold, speed: 140, life: 0.8, gravity: -20, size: 2
      });
    }

    if (e.state === "bashWind") {
      e.timer -= dt;
      e.vx = 0;
      e.flash = 0.1;
      if (e.timer <= 0) {
        e.state = "bash";
        e.timer = 0.34;
        e.bashDir = e.facing;
        DG.Audio.sfx("bossSlam");
      }
    } else if (e.state === "bash") {
      e.timer -= dt;
      e.vx = (e.bashDir || e.facing) * 215;
      if (e.timer <= 0) {
        e.state = "recover";
        e.timer = 0.75;
        e.vx = 0;
      }
    } else if (e.state === "fanWind") {
      e.timer -= dt;
      e.vx = 0;
      e.flash = 0.1;
      if (e.timer <= 0) {
        guardFan(e, g);
        e.state = "recover";
        e.timer = 0.8;
      }
    } else if (e.state === "slamWind") {
      e.timer -= dt;
      e.vx = 0;
      e.flash = 0.08;
      if (e.timer <= 0) {
        var cx = e.x + e.w / 2;
        spawnWave(g, cx, 1);
        spawnWave(g, cx, -1);
        DG.Game.shake(5, 0.3);
        DG.Audio.sfx("bossSlam");
        spawnParticles(g, cx, 218, 16, {
          color: "#8d8aa0", speed: 110, life: 0.6, gravity: 240, size: 2
        });
        e.state = "recover";
        e.timer = 0.9;
      }
    } else if (e.state === "recover") {
      e.timer -= dt;
      e.vx = 0;
      if (e.timer <= 0) {
        e.state = "idle";
        e.timer = e.enraged ? 1.3 : 2.0;
      }
    } else {
      e.state = "idle";
      e.facing = dx >= 0 ? 1 : -1;
      e.vx = Math.abs(dx) > 52 ? e.facing * (e.enraged ? 64 : 46) : 0;
      e.timer -= dt;
      if (e.timer <= 0) {
        if (dist < 110) {
          e.state = "bashWind";
          e.timer = 0.45;
        } else if (e.enraged && Math.random() < 0.4) {
          e.state = "slamWind";
          e.timer = 0.55;
        } else {
          e.state = "fanWind";
          e.timer = e.enraged ? 0.3 : 0.42;
        }
      }
    }
    groundMove(e, g, dt);
  }

  function hitEnemy(e, g, dmg, fromX, reso) {
    if (e.dead) return;
    e.hp -= dmg;
    e.flash = 0.08;
    if (e.type !== "moth" && e.type !== "puff" && e.type !== "guard") {
      e.vx += (e.x + e.w / 2 < fromX ? -1 : 1) * 60;
    }
    spawnParticles(g, e.x + e.w / 2, e.y + e.h / 2, 6, {
      color: DG.COLORS.star, speed: 110, life: 0.4, gravity: 250, size: 1
    });
    DG.Audio.sfx("hit");
    DG.Game.hitstop(0.05);
    DG.Game.addResonance(reso === undefined ? C.resonance.playerHit : reso);
    if (e.hp <= 0) killEnemy(e, g);
  }

  function killEnemy(e, g) {
    if (e.dead) return;
    e.dead = true;
    var conf = C.enemies[e.type];
    spawnParticles(g, e.x + e.w / 2, e.y + e.h / 2, 12, {
      color: DG.COLORS.star, speed: 140, life: 0.7, gravity: 180, size: 1
    });
    DG.Audio.sfx("enemyDie");
    var drop = U.randInt(conf.dropStars[0], conf.dropStars[1]);
    for (var i = 0; i < drop; i++) {
      spawnStar(g, e.x + e.w / 2 + U.rand(-6, 6), e.y + e.h / 2 + U.rand(-6, 6));
    }
    DG.Game.notifyKill(e);
    if (e.type === "guard") DG.Game.onGuardDefeated(e);
  }

  // ---------- Boss ----------
  function createBoss(x, y) {
    return {
      id: id(), x: x, y: y, w: 60, h: 60,
      hp: C.boss.maxHp, maxHp: C.boss.maxHp,
      active: false, dead: false, state: "intro",
      phase: 1, timer: 0, aiTimer: 2.2, patternIdx: 0,
      flash: 0, invuln: 0, anim: 0, contactCd: 0, dmgAcc: 0,
      pending: null, baseX: x, targetY: y, homeY: y,
      y0: y, cast: 0, riseT: 0, marks: [], descendT: 0,
      stage: 1, scale: 1, growT: 0, spiral: null
    };
  }

  function bossRect(b) {
    var sc = b.scale || 1;
    return { x: b.x - 34 * sc, y: b.y + 4 * sc, w: 68 * sc, h: 60 * sc };
  }

  function bossStage2Patterns() {
    return ["ring", "spiral", "pillars", "seekers", "wavePair", "summon"];
  }

  function bossPhasePatterns(phase) {
    if (phase === 1) return ["volley3", "volley3", "summon"];
    if (phase === 2) return ["volley5", "slam", "volley5", "slam"];
    return ["rain", "volley5", "rain"];
  }

  function updateBoss(b, g, dt) {
    b.anim += dt;
    b.flash = Math.max(0, b.flash - dt);
    b.invuln = Math.max(0, b.invuln - dt);
    b.cast = Math.max(0, b.cast - dt);
    b.contactCd = Math.max(0, b.contactCd - dt);

    if (b.state === "dying") return;
    if (!b.active) return;

    // 预警标记计时（被砸点的圆圈 / 遗忘之雨落点）
    for (var mi = b.marks.length - 1; mi >= 0; mi--) {
      var mk = b.marks[mi];
      mk.t -= dt;
      if (mk.t <= 0) {
        if (mk.rain) {
          addEnemyProjectile(g, {
            kind: "rain", x: mk.x, y: -12,
            vx: 0, vy: 230,
            damage: C.boss.rainDamage, life: 3, radius: 7
          });
          spawnParticles(g, mk.x, 4, 2, {
            color: DG.COLORS.rose, speed: 20, life: 0.3, gravity: 100, size: 1
          });
        } else if (mk.pillar) {
          addEnemyProjectile(g, {
            kind: "pillar", x: mk.x, y: 30,
            vx: 0, vy: 0,
            damage: C.boss.rainDamage, life: 0.7, radius: 14
          });
          spawnParticles(g, mk.x, 218, 8, {
            color: DG.COLORS.rose, speed: 70, life: 0.5, gravity: 160, size: 2
          });
        }
        b.marks.splice(mi, 1);
      }
    }

    var p = g.player;

    if (b.state === "intro") {
      b.descendT += dt;
      var k = Math.min(1, b.descendT / 1.8);
      b.y = U.lerp(-70, b.homeY, U.easeOut(k));
      if (k >= 1) {
        b.state = "idle";
      }
      return;
    }

    if (b.state === "idle") {
      driftBoss(b, g, dt, 0.8);
      return;
    }

    if (b.state === "grow") {
      b.growT += dt;
      var gk = Math.min(1, b.growT / 1.8);
      b.scale = U.lerp(1, 2, U.easeOut(gk));
      b.x += (240 - b.x) * Math.min(1, 5 * dt);
      b.y += (78 - b.y) * Math.min(1, 5 * dt);
      b.invuln = Math.max(b.invuln, 0.1);
      if (Math.random() < dt * 14) {
        spawnParticles(g, b.x + U.rand(-52, 52) * gk, b.y + U.rand(2, 96) * gk, 1, {
          color: Math.random() < 0.5 ? DG.COLORS.rose : DG.COLORS.star,
          speed: 40, life: 0.8, gravity: -25, size: 1
        });
      }
      if (gk >= 1) {
        b.scale = 2;
        b.x = 240;
        b.y = 78;
        b.state = "fight";
        b.phase = 4;
        b.aiTimer = 1.8;
        b.cast = 0.6;
        g.inputLocked = false;
        DG.Dialogue.line("D25");
        DG.Audio.sfx("bossSlam");
        DG.Game.shake(6, 0.4);
      }
      return;
    }

    if (b.state === "phaseChange") {
      b.timer -= dt;
      b.invuln = Math.max(b.invuln, 0.1);
      if (b.timer <= 0) {
        b.state = "fight";
        b.aiTimer = 0.8;
      }
      driftBoss(b, g, dt, 0.4);
      return;
    }

    if (b.state === "slamUp") {
      b.timer -= dt;
      b.y = U.lerp(b.homeY, 34, 1 - Math.max(0, b.timer / 0.5));
      if (b.timer <= 0) {
        b.state = "slamMark";
        b.timer = 0.8;
        b.marks.push({ x: p.x + p.w / 2, t: 0.8, max: 0.8 });
      }
      return;
    }
    if (b.state === "slamMark") {
      b.timer -= dt;
      if (b.timer <= 0) {
        b.state = "slamDown";
        b.timer = 0.16;
      }
      return;
    }
    if (b.state === "slamDown") {
      b.timer -= dt;
      b.y = U.lerp(34, b.homeY + 22, 1 - Math.max(0, b.timer / 0.16));
      if (b.timer <= 0) {
        b.y = b.homeY;
        DG.Audio.sfx("bossSlam");
        DG.Game.shake(6, 0.3);
        spawnParticles(g, b.x, 218, 18, {
          color: "#8d8aa0", speed: 120, life: 0.6, gravity: 260, size: 2
        });
        spawnWave(g, b.x, 1);
        spawnWave(g, b.x, -1);
        b.state = "fight";
        b.aiTimer = 1.2;
      }
      return;
    }

    // 第二阶段：巨大的固定形态
    if (b.stage === 2) {
      b.x = 240 + Math.sin(b.anim * 0.5) * 4;
      b.y = 78 + Math.sin(b.anim * 1.3) * 3;
      b.aiTimer -= dt;

      if (b.pending) {
        b.pending.t -= dt;
        if (b.pending.t <= 0) {
          var pp = b.pending.pat;
          b.pending = null;
          executeStage2Attack(b, g, pp);
        }
      } else if (!b.spiral && b.aiTimer <= 0) {
        var pats2 = bossStage2Patterns();
        var pat2 = pats2[b.patternIdx % pats2.length];
        b.patternIdx++;
        doBossAttack(b, g, pat2);
        b.aiTimer = 2.6;
      }
      if (b.spiral) updateSpiral(b, g, dt);

      var s2 = b.scale;
      if (b.contactCd <= 0 && U.aabb({
        x: b.x - 30 * s2, y: b.y + 12 * s2,
        w: 60 * s2, h: 44 * s2
      }, playerHitbox(p))) {
        if (hurtPlayer(p, g, C.boss.contactDamage, b.x)) b.contactCd = 1.5;
      }
      return;
    }

    // 战斗循环
    driftBoss(b, g, dt, 1);
    b.aiTimer -= dt;
    if (b.aiTimer <= 0) {
      var pats = bossPhasePatterns(b.phase);
      var pat = pats[b.patternIdx % pats.length];
      b.patternIdx++;
      doBossAttack(b, g, pat);
      b.aiTimer = b.phase === 3 ? 2.2 : (b.phase === 2 ? 2.7 : 3.2);
    }

    // 接触伤害
    if (b.contactCd <= 0 && U.aabb({ x: b.x - 28, y: b.y + 8, w: 56, h: 52 }, playerHitbox(p))) {
      if (hurtPlayer(p, g, C.boss.contactDamage, b.x)) b.contactCd = 1.5;
    }
  }

  function driftBoss(b, g, dt, speed) {
    var center = g.level.width * 0.68;
    var targetX = center + Math.sin(b.anim * 0.6) * 70;
    b.x += (targetX - b.x) * Math.min(1, 1.2 * speed * dt);
    var ty = b.homeY + Math.sin(b.anim * 1.1) * 8;
    if (b.state === "fight" || b.state === "phaseChange") {
      b.y += (ty - b.y) * Math.min(1, 2 * dt);
    }
  }

  function doBossAttack(b, g, pat) {
    var p = g.player;
    if (b.stage === 2) {
      b.pending = { pat: pat, t: pat === "pillars" ? 0.7 : 0.45 };
      b.cast = b.pending.t + 0.2;
      DG.Audio.sfx("bossIn");
      return;
    }
    if (pat === "volley3" || pat === "volley5") {
      b.cast = 0.4;
      DG.Audio.sfx("bossIn");
      var n = pat === "volley3" ? 3 : 5;
      var sx = b.x, sy = b.y + 30;
      var base = Math.atan2(p.y + p.h / 2 - sy, p.x + p.w / 2 - sx);
      for (var i = 0; i < n; i++) {
        var spread = 0.38;
        var ang = base + (i - (n - 1) / 2) * spread;
        addEnemyProjectile(g, {
          kind: "fog", x: sx, y: sy,
          vx: Math.cos(ang) * 110, vy: Math.sin(ang) * 110,
          damage: C.boss.projectileDamage, life: 4, radius: 6
        });
      }
    } else if (pat === "summon") {
      var alive = 0;
      for (var j = 0; j < g.enemies.length; j++) {
        if (!g.enemies[j].dead && g.enemies[j].summoned) alive++;
      }
      var spots = [b.x - 90, b.x + 70];
      for (var s = 0; s < spots.length && alive < 4; s++) {
        var x = U.clamp(spots[s], 40, g.level.width - 60);
        var e = createEnemy("slime", x, 210);
        e.summoned = true;
        e.active = true;
        e.spawnX = x;
        e.spawnY = 210;
        e.vy = -220;
        g.enemies.push(e);
        alive++;
        spawnParticles(g, x + 7, 214, 8, {
          color: "#5c5c6b", speed: 70, life: 0.5, gravity: 150, size: 2
        });
      }
      b.cast = 0.3;
    } else if (pat === "slam") {
      b.state = "slamUp";
      b.timer = 0.5;
    } else if (pat === "rain") {
      b.cast = 0.5;
      for (var r = 0; r < 6; r++) {
        var rx = 60 + Math.random() * (g.level.width - 120);
        b.marks.push({ x: rx, t: 0.7, max: 0.7, rain: true });
      }
    }
  }

  function executeStage2Attack(b, g, pat) {
    var p = g.player;
    var sx = b.x, sy = b.y + 40 * b.scale;

    if (pat === "ring") {
      var n = 14;
      var off = Math.random() * Math.PI * 2;
      for (var i = 0; i < n; i++) {
        var a = off + (i / n) * Math.PI * 2;
        addEnemyProjectile(g, {
          kind: "fog", x: sx, y: sy,
          vx: Math.cos(a) * 92, vy: Math.sin(a) * 92,
          damage: C.boss.projectileDamage, life: 4.5, radius: 6
        });
      }
      DG.Audio.sfx("bossSlam");
      DG.Game.shake(3, 0.25);
    } else if (pat === "spiral") {
      b.spiral = { t: 1.8, angle: Math.random() * Math.PI * 2, acc: 0 };
    } else if (pat === "pillars") {
      var xs = [70, 155, 240, 325, 410];
      for (var k = 0; k < xs.length; k++) {
        b.marks.push({ x: xs[k], t: 0.7, max: 0.7, pillar: true });
      }
    } else if (pat === "seekers") {
      for (var s = 0; s < 4; s++) {
        var ang = -Math.PI / 2 + (s - 1.5) * 0.5;
        addEnemyProjectile(g, {
          kind: "orb", x: sx, y: sy,
          vx: Math.cos(ang) * 72, vy: Math.sin(ang) * 72,
          damage: C.boss.projectileDamage, life: 5,
          radius: 6, turn: 1.1, target: p
        });
      }
    } else if (pat === "wavePair") {
      spawnWave(g, b.x, 1);
      spawnWave(g, b.x, -1);
      DG.Audio.sfx("bossSlam");
      DG.Game.shake(4, 0.25);
    } else if (pat === "summon") {
      for (var m = 0; m < 2; m++) {
        var x2 = U.clamp(b.x + (m === 0 ? -110 : 110), 40, g.level.width - 60);
        var en = createEnemy("slime", x2, 210);
        en.summoned = true;
        en.active = true;
        en.spawnX = x2;
        en.spawnY = 210;
        en.vy = -200;
        g.enemies.push(en);
        spawnParticles(g, x2 + 7, 214, 8, {
          color: "#5c5c6b", speed: 70, life: 0.5, gravity: 150, size: 2
        });
      }
      b.cast = 0.3;
    }
  }

  function updateSpiral(b, g, dt) {
    b.spiral.t -= dt;
    b.spiral.acc -= dt;
    if (b.spiral.acc <= 0) {
      b.spiral.acc = 0.12;
      var a = b.spiral.angle;
      var sx = b.x, sy = b.y + 40 * b.scale;
      addEnemyProjectile(g, {
        kind: "fog", x: sx, y: sy,
        vx: Math.cos(a) * 86, vy: Math.sin(a) * 86,
        damage: C.boss.projectileDamage, life: 5, radius: 5
      });
      b.spiral.angle += 0.45;
    }
    if (b.spiral.t <= 0) {
      b.spiral = null;
      b.aiTimer = Math.max(b.aiTimer, 1.0);
    }
  }

  function spawnWave(g, x, dir) {
    addEnemyProjectile(g, {
      kind: "wave", x: x, y: 214,
      vx: dir * 180, vy: 0,
      damage: C.boss.slamWaveDamage, life: 3, radius: 8
    });
  }

  function addEnemyProjectile(g, opt) {
    var count = 0;
    for (var i = 0; i < g.projectiles.length; i++) {
      if (g.projectiles[i].owner === "enemy") count++;
    }
    var cap = (g.boss && g.boss.stage === 2) ? C.boss.maxProjectiles2 : C.boss.maxProjectiles;
    if (count >= cap) return;
    opt.id = id();
    opt.owner = "enemy";
    g.projectiles.push(opt);
  }

  function hitBoss(b, g, dmg, reso) {
    if (b.dead || b.state === "dying" || b.state === "intro" || b.invuln > 0) return;
    b.hp -= dmg;
    b.flash = 0.08;
    DG.Audio.sfx("hit");
    DG.Game.hitstop(0.05);
    DG.Game.addResonance(reso === undefined ? C.resonance.playerHit : reso);
    spawnParticles(g, b.x + U.rand(-20, 20), b.y + U.rand(10, 50), 4, {
      color: DG.COLORS.star, speed: 90, life: 0.4, gravity: 120, size: 1
    });
    b.dmgAcc += dmg;
    if (b.dmgAcc >= b.maxHp * 0.15) {
      b.dmgAcc = 0;
      spawnParticles(g, b.x + U.rand(-24, 24), b.y + U.rand(10, 54), 8, {
        color: "#8d8aa0", speed: 70, life: 0.7, gravity: 160, size: 2
      });
    }
    // 真身阶段血见底：进入最后的合击演出，不直接死
    if (b.stage === 2 && !g.finisherUsed && b.hp <= C.boss.finalBlowHp) {
      DG.Game.startFinisher();
      return;
    }
    if (b.hp <= 0) {
      b.hp = 0;
      if (b.stage === 1) DG.Game.startBossStage2();
      else DG.Game.onBossDefeated();
      return;
    }
    var ratio = b.hp / b.maxHp;
    if (b.stage === 1) {
      if (b.phase === 1 && ratio <= C.boss.phase2At) {
        enterPhase(b, g, 2);
      } else if (b.phase === 2 && ratio <= C.boss.phase3At) {
        enterPhase(b, g, 3);
      }
    }
  }

  function enterPhase(b, g, phase) {
    b.phase = phase;
    b.state = "phaseChange";
    b.timer = 0.8;
    b.invuln = 0.8;
    b.aiTimer = 1.2;
    b.patternIdx = 0;
    b.marks.length = 0;
    // 清除敌方弹幕
    for (var i = g.projectiles.length - 1; i >= 0; i--) {
      if (g.projectiles[i].owner === "enemy") g.projectiles.splice(i, 1);
    }
    if (g.boss) g.boss.cast = 0.8;
    DG.Game.shake(4, 0.35);
    spawnParticles(g, b.x, b.y + 30, 24, {
      color: DG.COLORS.rose, speed: 150, life: 0.8, gravity: 60, size: 2
    });
    spawnParticles(g, b.x, b.y + 30, 16, {
      color: "#9a9aa8", speed: 110, life: 0.9, gravity: 40, size: 2
    });
    DG.Game.onBossPhase(phase);
  }

  // ---------- 弹幕 ----------
  function updateProjectiles(g, dt) {
    var p = g.player;
    for (var i = g.projectiles.length - 1; i >= 0; i--) {
      var pr = g.projectiles[i];
      if (!pr) continue;
      pr.life -= dt;

      // 轻微追踪
      if (pr.turn && pr.target) {
        var tx, ty;
        if (pr.owner === "ally") {
          var t = pr.target;
          if (t.dead) { pr.target = null; }
          else {
            var ctr = targetCenter(t, g);
            steer(pr, ctr.x, ctr.y, pr.turn, dt);
          }
        } else {
          tx = p.x + p.w / 2;
          ty = p.y + p.h / 2;
          steer(pr, tx, ty, pr.turn, dt);
        }
      }

      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;

      // 尾迹
      if (pr.owner === "ally") {
        pr.trail = (pr.trail || 0) + dt;
        if (pr.trail > 0.03) {
          pr.trail = 0;
          g.particles.push({
            x: pr.x, y: pr.y, vx: 0, vy: 0,
            life: 0.2, maxLife: 0.2,
            color: pr.kind === "goldStar" ? DG.COLORS.gold : DG.COLORS.mint,
            size: 1, gravity: 0
          });
        }
      }

      if (pr.life <= 0 || pr.x < -20 || pr.x > g.level.width + 20 || pr.y < -30 || pr.y > 290) {
        g.projectiles.splice(i, 1);
        continue;
      }

      if (pr.owner === "ally") {
        var hitSomething = false;
        for (var e = 0; e < g.enemies.length; e++) {
          var en = g.enemies[e];
          if (en.dead) continue;
          if (circleRect(pr, en)) {
            hitEnemy(en, g, pr.damage, pr.x, C.resonance.companionHit);
            hitSomething = true;
            break;
          }
        }
        if (!hitSomething && g.boss && g.boss.active && !g.boss.dead) {
          if (circleRect(pr, bossRect(g.boss))) {
            hitBoss(g.boss, g, pr.damage, C.resonance.companionHit);
            hitSomething = true;
          }
        }
        if (hitSomething) {
          spawnParticles(g, pr.x, pr.y, 3, {
            color: DG.COLORS.star, speed: 80, life: 0.3, gravity: 100, size: 1
          });
          if (g.projectiles[i] === pr) g.projectiles.splice(i, 1);
        }
      } else if (pr.kind === "pillar") {
        if (!pr.hit && U.aabb(playerHitbox(p), {
          x: pr.x - 15, y: 20, w: 30, h: 204
        })) {
          if (hurtPlayer(p, g, pr.damage, pr.x)) {
            pr.hit = true;
            spawnParticles(g, p.x + p.w / 2, p.y + 14, 6, {
              color: DG.COLORS.danger, speed: 80, life: 0.35, gravity: 80, size: 1
            });
          }
        }
      } else {
        if (U.aabb(playerHitbox(p), {
          x: pr.x - pr.radius, y: pr.y - pr.radius,
          w: pr.radius * 2, h: pr.radius * 2
        })) {
          if (hurtPlayer(p, g, pr.damage, pr.x)) {
            if (g.projectiles[i] === pr) g.projectiles.splice(i, 1);
            spawnParticles(g, pr.x, pr.y, 5, {
              color: DG.COLORS.danger, speed: 80, life: 0.35, gravity: 80, size: 1
            });
          }
        }
      }
    }
  }

  function steer(pr, tx, ty, turn, dt) {
    var cur = Math.atan2(pr.vy, pr.vx);
    var want = Math.atan2(ty - pr.y, tx - pr.x);
    var diff = Math.atan2(Math.sin(want - cur), Math.cos(want - cur));
    var maxTurn = turn * dt;
    var na = cur + U.clamp(diff, -maxTurn, maxTurn);
    var spd = Math.sqrt(pr.vx * pr.vx + pr.vy * pr.vy);
    pr.vx = Math.cos(na) * spd;
    pr.vy = Math.sin(na) * spd;
  }

  function circleRect(c, r) {
    var cx = U.clamp(c.x, r.x, r.x + r.w);
    var cy = U.clamp(c.y, r.y, r.y + r.h);
    return U.dist2(c.x, c.y, cx, cy) <= c.radius * c.radius;
  }

  // ---------- 粒子 ----------
  function spawnParticles(g, x, y, count, opt) {
    for (var i = 0; i < count; i++) {
      if (g.particles.length >= C.maxParticles) g.particles.shift();
      var ang = Math.random() * Math.PI * 2;
      var spd = (opt.speed || 80) * (0.4 + Math.random() * 0.8);
      g.particles.push({
        x: x, y: y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (opt.lift || 0),
        life: (opt.life || 0.5) * (0.7 + Math.random() * 0.6),
        maxLife: opt.life || 0.5,
        color: opt.color || DG.COLORS.star,
        size: opt.size || 1,
        gravity: opt.gravity === undefined ? 180 : opt.gravity
      });
    }
  }

  function updateParticles(g, dt) {
    for (var i = g.particles.length - 1; i >= 0; i--) {
      var pt = g.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) { g.particles.splice(i, 1); continue; }
      pt.vy += pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    }
  }

  // ---------- 星光 ----------
  function createFlowers(level) {
    var out = [];
    var fs = level.flowers || [];
    for (var i = 0; i < fs.length; i++) {
      out.push({ x: fs[i].x, y: fs[i].y, line: fs[i].line, phase: U.rand(0, Math.PI * 2), taken: false });
    }
    return out;
  }

  function updateFlowers(g, dt) {
    var p = g.player;
    for (var i = 0; i < g.flowers.length; i++) {
      var f = g.flowers[i];
      f.phase += dt;
      if (f.taken) continue;
      if (U.dist(f.x, f.y, p.x + p.w / 2, p.y + p.h / 2) < 24) {
        f.taken = true;
        g.run.flowers++;
        DG.Game.addResonance(C.resonance.flowerGain);
        healPlayer(p, C.flowerHeal);
        DG.Audio.sfx("flower");
        spawnParticles(g, f.x, f.y, 12, {
          color: DG.COLORS.rose, speed: 90, life: 0.8, gravity: -30, size: 1
        });
        spawnParticles(g, f.x, f.y, 6, {
          color: DG.COLORS.star, speed: 60, life: 0.7, gravity: -20, size: 1
        });
        if (f.line) DG.Dialogue.line(f.line);
        if (g.run.flowers >= DG.TOTAL_FLOWERS) DG.Dialogue.line("F07");
        DG.Game.updateHUD();
      }
    }
  }

  function spawnStar(g, x, y) {
    g.pickups.push({
      x: x, y: y, vy: U.rand(-70, -30), vx: U.rand(-25, 25),
      phase: U.rand(0, Math.PI * 2), life: 0,
      grounded: false
    });
  }

  function updatePickups(g, dt) {
    var p = g.player;
    for (var i = g.pickups.length - 1; i >= 0; i--) {
      var s = g.pickups[i];
      s.life += dt;
      s.phase += dt * 3;

      var px = p.x + p.w / 2, py = p.y + p.h / 2;
      var d = U.dist(s.x, s.y, px, py);

      if (d < C.player.starMagnet) {
        var k = Math.min(1, 7 * dt);
        s.x += (px - s.x) * k;
        s.y += (py - s.y) * k;
      } else {
        s.vy += 500 * dt;
        s.x += (s.vx || 0) * dt;
        s.y += s.vy * dt;
        if (s.y > 214) {
          s.y = 214;
          s.vy = 0;
          s.vx = 0;
          s.grounded = true;
        }
      }

      if (d < 14) {
        g.pickups.splice(i, 1);
        healPlayer(p, C.starHeal);
        g.run.stars++;
        if (!p.hasWings && g.run.stars >= C.player.wingStarThreshold) {
          DG.Game.unlockWings();
        }
        DG.Audio.sfx("pickup");
        spawnParticles(g, s.x, s.y, 5, {
          color: DG.COLORS.star, speed: 70, life: 0.35, gravity: -40, size: 1
        });
        DG.Game.updateHUD();
      }
    }
  }

  return {
    createPlayer: createPlayer,
    createCompanion: createCompanion,
    createEnemy: createEnemy,
    createBoss: createBoss,
    updatePlayer: updatePlayer,
    updateCompanion: updateCompanion,
    updateEnemy: updateEnemy,
    updateBoss: updateBoss,
    updateProjectiles: updateProjectiles,
    updateParticles: updateParticles,
    updatePickups: updatePickups,
    updateFlowers: updateFlowers,
    createFlowers: createFlowers,
    hurtPlayer: hurtPlayer,
    healPlayer: healPlayer,
    hitEnemy: hitEnemy,
    hitBoss: hitBoss,
    companionDash: companionDash,
    spawnParticles: spawnParticles,
    grantWings: grantWings,
    spawnStar: spawnStar,
    addEnemyProjectile: addEnemyProjectile,
    playerHitbox: playerHitbox,
    ENEMY_SIZE: ENEMY_SIZE
  };
})();
