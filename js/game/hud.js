// js/game/hud.js — HUD、输入（键盘 + 多点触控）、暂停面板、区域横幅
DG.Input = (function () {
  var state = DG.Game.input;
  var kb = {};    // code -> action
  var ptr = {};   // pointerId -> action
  var MAP = {
    ArrowLeft: "left", KeyA: "left",
    ArrowRight: "right", KeyD: "right",
    Space: "jump", KeyW: "jump", ArrowUp: "jump",
    KeyJ: "attack", KeyK: "attack",
    KeyL: "special"
  };

  function recompute() {
    var acts = { left: false, right: false, jump: false, attack: false, special: false };
    var k;
    for (k in kb) if (kb.hasOwnProperty(k) && kb[k]) acts[kb[k]] = true;
    for (k in ptr) if (ptr.hasOwnProperty(k) && ptr[k]) acts[ptr[k]] = true;

    if (acts.jump && !state.jump) state.jumpPressed = true;
    if (acts.attack && !state.attack) state.attackPressed = true;
    if (acts.special && !state.special) state.specialPressed = true;
    state.left = acts.left;
    state.right = acts.right;
    state.jump = acts.jump;
    state.attack = acts.attack;
    state.special = acts.special;
  }

  function clear() {
    kb = {};
    ptr = {};
    state.left = state.right = state.jump = state.attack = state.special = false;
    state.jumpPressed = state.attackPressed = state.specialPressed = false;
    var btns = document.querySelectorAll(".touch-btn.is-down");
    for (var i = 0; i < btns.length; i++) btns[i].classList.remove("is-down");
  }

  function onKeyDown(e) {
    if (e.repeat) {
      if (MAP[e.code]) e.preventDefault();
      return;
    }
    var action = MAP[e.code];
    if (action) {
      if (DG.App && DG.App.screen === "game") e.preventDefault();
      kb[e.code] = action;
      recompute();
      unlockAudio();
      return;
    }
    if (e.code === "Escape" || e.code === "KeyP") {
      if (DG.App && DG.App.screen === "game") {
        e.preventDefault();
        DG.Game.togglePause();
      }
    } else if (e.code === "KeyM") {
      if (DG.App && DG.App.screen === "game") DG.HUD.toggleMute();
    }
  }

  function onKeyUp(e) {
    if (MAP[e.code]) {
      delete kb[e.code];
      recompute();
    }
  }

  function unlockAudio() { DG.Audio.unlock(); }

  function bindTouchButtons() {
    var btns = document.querySelectorAll(".touch-btn");
    for (var i = 0; i < btns.length; i++) {
      (function (btn) {
        var action = btn.getAttribute("data-action");
        btn.addEventListener("pointerdown", function (e) {
          e.preventDefault();
          e.stopPropagation();
          unlockAudio();
          try { btn.setPointerCapture(e.pointerId); } catch (err) {}
          ptr[e.pointerId] = action;
          btn.classList.add("is-down");
          recompute();
        });
        function up(e) {
          if (ptr[e.pointerId] !== undefined) {
            delete ptr[e.pointerId];
            btn.classList.remove("is-down");
            recompute();
          }
        }
        btn.addEventListener("pointerup", up);
        btn.addEventListener("pointercancel", up);
        btn.addEventListener("lostpointercapture", up);
        btn.addEventListener("contextmenu", function (e) { e.preventDefault(); });
      })(btns[i]);
    }
  }

  function bindCanvas() {
    var canvas = document.getElementById("game");
    if (!canvas) return;
    canvas.addEventListener("pointerdown", function (e) {
      if (DG.App && DG.App.screen !== "game") return;
      e.preventDefault();
      unlockAudio();
      if (DG.Game.isPaused()) return;
      ptr[e.pointerId] = "attack";
      recompute();
    });
    function up(e) {
      if (ptr[e.pointerId] === "attack") {
        delete ptr[e.pointerId];
        recompute();
      }
    }
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
  }

  function init() {
    window.addEventListener("keydown", onKeyDown, { passive: false });
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", function () {
      clear();
      if (DG.App && DG.App.screen === "game" && DG.Game.isActive()) DG.Game.pause();
    });
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) {
        clear();
        if (DG.App && DG.App.screen === "game" && DG.Game.isActive()) DG.Game.pause();
      }
    });
    bindTouchButtons();
    bindCanvas();
  }

  return { init: init, clear: clear, recompute: recompute, unlockAudio: unlockAudio };
})();

DG.HUD = (function () {
  var C = DG.CONFIG;
  var el = {};
  var lastHp = -1, lastStars = -1, lastGuardian = null, lastReso = -1, lastReady = null;
  var lastWing = null, lastSword = null;
  var bannerTimer = null;
  var hintTimer = null;
  var quitArmed = false;

  function init() {
    el.hpFill = DG.U.$("#hp-fill");
    el.hpWrap = DG.U.$("#hp-wrap");
    el.starCount = DG.U.$("#star-count");
    el.guardBadge = DG.U.$("#guard-badge");
    el.bossBar = DG.U.$("#boss-bar");
    el.bossFill = DG.U.$("#boss-fill");
    el.banner = DG.U.$("#banner");
    el.bannerName = DG.U.$("#banner-name");
    el.bannerSub = DG.U.$("#banner-sub");
    el.pausePanel = DG.U.$("#pause-panel");
    el.muteGame = DG.U.$("#btn-mute-game");
    el.muteGlyph = DG.U.$("#mute-glyph");
    el.pauseBtn = DG.U.$("#btn-pause-game");
    el.quitBtn = DG.U.$("#btn-quit");
    el.quitConfirm = DG.U.$("#quit-confirm");
    el.mutePause = DG.U.$("#btn-mute-pause");
    el.touchDeck = DG.U.$("#touch-controls");
    el.ctlHint = DG.U.$("#ctl-hint");
    el.iconHeart = DG.U.$("#icon-heart");
    el.iconStar = DG.U.$("#icon-star");
    el.iconShield = DG.U.$("#icon-shield");
    el.resoWrap = DG.U.$("#reso-wrap");
    el.resoFill = DG.U.$("#reso-fill");
    el.touchAtk = DG.U.$(".touch-atk");
    el.touchSpecial = DG.U.$(".touch-special");
    el.wingBadge = DG.U.$("#wing-badge");
    el.swordBadge = DG.U.$("#sword-badge");
    el.iconWing = DG.U.$("#icon-wing");
    el.iconSwordHud = DG.U.$("#icon-sword-hud");

    // 像素图标
    if (DG.Art) {
      el.iconHeart.src = DG.Art.dataURL("heart");
      el.iconStar.src = DG.Art.dataURL("starIcon");
      el.iconShield.src = DG.Art.dataURL("shieldIcon");
      if (el.iconWing) el.iconWing.src = DG.Art.dataURL("wingIcon");
      if (el.iconSwordHud) el.iconSwordHud.src = DG.Art.dataURL("swordIcon");
    }

    if (DG.U.isTouch) {
      el.touchDeck.hidden = false;
      if (el.ctlHint) el.ctlHint.textContent = DG.U.t(DG.COPY.hintTouch);
      document.getElementById("screen-game").classList.add("is-touch");
    }

    DG.U.on(el.muteGame, "click", function () { toggleMute(); });
    DG.U.on(el.mutePause, "click", function () { toggleMute(); });
    DG.U.on(el.pauseBtn, "click", function () { DG.Game.togglePause(); });
    DG.U.on(document.getElementById("btn-resume"), "click", function () {
      DG.Game.resume();
    });
    DG.U.on(el.quitBtn, "click", function () {
      if (!quitArmed) {
        quitArmed = true;
        el.quitBtn.textContent = DG.COPY.pauseQuitConfirm;
        el.quitConfirm.hidden = false;
        el.quitBtn.classList.add("is-armed");
        return;
      }
      quitArmed = false;
      DG.Game.resume();
      DG.Game.stop();
      DG.App.go("title");
    });

    updateMuteUI();
  }

  function reset() {
    lastHp = -1; lastStars = -1; lastGuardian = null; lastReso = -1; lastReady = null;
    lastWing = null; lastSword = null;
    if (el.wingBadge) el.wingBadge.hidden = true;
    if (el.swordBadge) el.swordBadge.hidden = true;
    if (el.resoFill) el.resoFill.style.width = "0%";
    if (el.resoWrap) el.resoWrap.classList.remove("ready");
    if (el.touchAtk) el.touchAtk.classList.remove("is-ready");
    if (el.touchSpecial) el.touchSpecial.classList.remove("is-ready");
    if (el.hpFill) el.hpFill.style.width = "100%";
    if (el.starCount) el.starCount.textContent = "0";
    if (el.guardBadge) el.guardBadge.hidden = true;
    if (el.bossBar) el.bossBar.hidden = true;
    if (el.pausePanel) el.pausePanel.hidden = true;
    if (el.banner) el.banner.classList.remove("show");
    quitArmed = false;
    if (hintTimer) { clearTimeout(hintTimer); hintTimer = null; }
    if (el.quitBtn) {
      el.quitBtn.textContent = DG.COPY.pauseQuit;
      el.quitBtn.classList.remove("is-armed");
    }
    if (el.quitConfirm) el.quitConfirm.hidden = true;
    if (el.ctlHint) el.ctlHint.classList.remove("fade-out");
  }

  function sync(g) {
    if (!g || !g.player) return;
    var p = g.player;
    if (p.hp !== lastHp) {
      lastHp = p.hp;
      var pct = DG.U.clamp(p.hp / p.maxHp, 0, 1) * 100;
      if (el.hpFill) el.hpFill.style.width = pct + "%";
      if (el.hpWrap) el.hpWrap.classList.toggle("low", pct <= 30);
    }
    if (g.run.stars !== lastStars) {
      lastStars = g.run.stars;
      if (el.starCount) el.starCount.textContent = String(g.run.stars);
    }
    var reso = g.run.resonance || 0;
    if (reso !== lastReso) {
      lastReso = reso;
      if (el.resoFill) el.resoFill.style.width = (reso / C.resonance.max * 100) + "%";
    }
    var ready = reso >= C.resonance.max;
    if (ready !== lastReady) {
      lastReady = ready;
      if (el.resoWrap) el.resoWrap.classList.toggle("ready", ready);
      if (el.touchSpecial) el.touchSpecial.classList.toggle("is-ready", ready);
    }
    var guard = !!(g.comp && g.comp.guardian);
    if (guard !== lastGuardian) {
      lastGuardian = guard;
      if (el.guardBadge) el.guardBadge.hidden = !guard;
    }
    var wing = !!(g.player && g.player.hasWings);
    if (wing !== lastWing) {
      lastWing = wing;
      if (el.wingBadge) el.wingBadge.hidden = !wing;
    }
    var sword = !!(g.run && g.run.hasSword);
    if (sword !== lastSword) {
      lastSword = sword;
      if (el.swordBadge) el.swordBadge.hidden = !sword;
    }
    if (el.ctlHint && !hintTimer) {
      hintTimer = setTimeout(function () {
        if (el.ctlHint) el.ctlHint.classList.add("fade-out");
      }, 10000);
    }
  }

  function setBoss(show, ratio, large) {
    if (!el.bossBar) return;
    el.bossBar.hidden = !show;
    el.bossBar.classList.toggle("is-large", !!large);
    if (show && el.bossFill) {
      el.bossFill.style.width = (DG.U.clamp(ratio, 0, 1) * 100) + "%";
    }
  }

  function showBanner(name, sub) {
    if (!el.banner) return;
    el.bannerName.textContent = name;
    el.bannerSub.textContent = sub || "";
    el.banner.classList.remove("show");
    void el.banner.offsetWidth;
    el.banner.classList.add("show");
    if (bannerTimer) clearTimeout(bannerTimer);
    bannerTimer = setTimeout(function () {
      el.banner.classList.remove("show");
    }, 2400);
  }

  function showPause(v) {
    if (!el.pausePanel) return;
    el.pausePanel.hidden = !v;
    if (v) {
      quitArmed = false;
      if (el.quitBtn) {
        el.quitBtn.textContent = DG.COPY.pauseQuit;
        el.quitBtn.classList.remove("is-armed");
      }
      if (el.quitConfirm) el.quitConfirm.hidden = true;
      updateMuteUI();
    }
  }

  function toggleMute() {
    var m = DG.Audio.toggleMute();
    updateMuteUI();
    return m;
  }

  function updateMuteUI() {
    var m = DG.Audio.isMuted();
    if (el.muteGlyph) el.muteGlyph.textContent = "♪";
    if (el.muteGame) el.muteGame.classList.toggle("is-muted", m);
    if (el.mutePause) {
      el.mutePause.textContent = m ? DG.COPY.pauseUnmute : DG.COPY.pauseMute;
    }
    var storyBtn = document.querySelector("#btn-mute-story");
    if (storyBtn) storyBtn.classList.toggle("is-muted", m);
  }

  return {
    init: init, sync: sync, reset: reset, setBoss: setBoss,
    showBanner: showBanner, showPause: showPause,
    toggleMute: toggleMute, updateMuteUI: updateMuteUI
  };
})();
