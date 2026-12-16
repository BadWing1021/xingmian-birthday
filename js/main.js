// js/main.js — 启动、主循环、音频解锁、调试快捷键
(function () {
  var C = DG.CONFIG;
  var last = 0;

  function boot() {
    DG.Art.init();
    DG.Dialogue.init(document.getElementById("bubbles"));
    DG.Game.init(document.getElementById("game"));
    DG.HUD.init();
    DG.Input.init();
    DG.App.init();
    DG.App.initStarfield();

    // favicon：程序生成的像素星星
    try {
      var icon = document.getElementById("favicon");
      if (icon) icon.href = DG.Art.dataURL("starIcon");
    } catch (e) {}

    var desc = document.querySelector('meta[name="description"]');
    if (desc) desc.setAttribute("content", C.siteTitle + "：一封来自梦境的生日邀请函。");

    // 首次交互解锁音频
    function firstGesture() {
      DG.Audio.unlock();
      document.removeEventListener("pointerdown", firstGesture);
      document.removeEventListener("keydown", firstGesture);
      DG.Audio.playMusic("dream");
    }
    document.addEventListener("pointerdown", firstGesture);
    document.addEventListener("keydown", firstGesture);

    // 预排队背景音乐（等待解锁后自动播放）
    DG.Audio.playMusic("dream");

    // 调试快捷键
    if (C.debug) {
      window.addEventListener("keydown", function (e) {
        if (e.code === "Digit1") { DG.Game.stop(); DG.App.go("title"); }
        else if (e.code === "Digit2") { DG.App.go("story"); }
        else if (e.code === "Digit3") { DG.App.go("game"); }
        else if (e.code === "Digit4") {
          var bossIdx = DG.LEVELS.findIndex(function (l) { return l.isBoss; });
          DG.App.go("game");
          setTimeout(function () { DG.Game.debugStart(bossIdx); }, 700);
        }
        else if (e.code === "Digit5") {
          DG.Game.stop();
          DG.App.enterEnding({ stars: 12, deaths: 1, guardianUsed: true, plain: false });
        } else if (e.code === "KeyB") {
          var g = DG.Game.getState();
          if (g) g.debugBoxes = !g.debugBoxes;
        } else if (e.code === "KeyH") {
          var g2 = DG.Game.getState();
          if (g2 && g2.player) { g2.player.hp = g2.player.maxHp; DG.HUD.sync(g2); }
        } else if (e.code === "KeyK") {
          var g3 = DG.Game.getState();
          if (g3 && g3.player) {
            g3.player.invulnTimer = 0;
            g3.player.hp = 1;
            DG.Ent.hurtPlayer(g3.player, g3, 5, g3.player.x + 20);
          }
        }
      });
    }

    last = performance.now();
    requestAnimationFrame(frame);
  }

  function frame(now) {
    var dt = Math.min((now - last) / 1000, 0.1);
    last = now;

    if (DG.App.screen === "game") {
      DG.Game.tick(dt);
    }
    DG.App.tick(dt);

    requestAnimationFrame(frame);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
