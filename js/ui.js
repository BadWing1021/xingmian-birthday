// js/ui.js — 页面流转、星野背景、故事页、结局页（蛋糕/蜡烛/彩带）
DG.App = (function () {
  var U = DG.U, C = DG.CONFIG;
  var screen = "title";
  var switching = false;
  var storyBuilt = false;

  var fadeEl = null;

  function init() {
    fadeEl = document.getElementById("fade");
    fillCopy();
    bindButtons();
    updateReturning();
    document.title = C.siteTitle + " · 给" + C.recipientName + "的生日邀请";
  }

  function fillCopy() {
    U.$("#title-sub").textContent = U.t(DG.COPY.titleSub);
    U.$("#letter-to").textContent = U.t(DG.COPY.letterTo);
    var letterPs = document.querySelectorAll("#screen-choice .letter > p:not(.letter-to):not(.letter-mark):not(.letter-ask):not(.letter-foot)");
    for (var i = 0; i < letterPs.length && i < DG.COPY.letterLines.length; i++) {
      letterPs[i].textContent = U.t(DG.COPY.letterLines[i]);
    }
    U.$(".letter-ask").textContent = U.t(DG.COPY.letterAsk);
    U.$("#btn-story .choice-main").textContent = DG.COPY.choiceA;
    U.$("#btn-story .choice-sub").textContent = DG.COPY.choiceASub;
    U.$("#btn-game .choice-main").textContent = DG.COPY.choiceB;
    U.$("#btn-game .choice-sub").textContent = DG.COPY.choiceBSub;
    U.$(".letter-foot").textContent = DG.COPY.letterFoot;

    U.$("#screen-story .eyebrow").textContent = DG.COPY.storyTitle;
    U.$("#screen-story .story-head h2").textContent = DG.COPY.storySub;
    U.$(".story-card > p").textContent = DG.COPY.storyCard;
    U.$("#btn-story-to-game").textContent = DG.COPY.storyToGame;
    U.$("#btn-story-ending").textContent = DG.COPY.storyEnding;
    U.$("#btn-story-home").textContent = DG.COPY.storyHome;
    U.$(".story-foot").textContent = U.t("{{world}} · {{year}}");

    U.$("#ending-title").textContent = U.t(DG.COPY.endingTitle);
    U.$("#ending-sub").textContent = U.t(DG.COPY.endingSub);
    U.$("#blow-tip").textContent = DG.COPY.blowTip;
    U.$("#btn-blow").textContent = DG.COPY.blowBtn;
    U.$("#letter-to-ending").textContent = U.t(DG.COPY.letterTitle);
    var eLetterLines = U.$("#ending-letter-lines");
    if (eLetterLines) {
      eLetterLines.textContent = "";
      for (var j = 0; j < DG.COPY.letterLines2.length; j++) {
        var line = document.createElement("p");
        line.textContent = U.t(DG.COPY.letterLines2[j]);
        eLetterLines.appendChild(line);
      }
    }
    U.$("#letter-sign").textContent = U.t(DG.COPY.letterSign);
    U.$("#btn-replay").textContent = DG.COPY.replay;
    U.$("#btn-reread").textContent = DG.COPY.reread;
    U.$("#btn-home").textContent = DG.COPY.home;
    U.$("#ending-foot").textContent = U.t(DG.COPY.endingFoot);
    U.$("#ending-eyebrow") && (U.$("#ending-eyebrow").textContent = DG.COPY.endingEyebrow);
    var eyebrow = document.querySelector("#screen-ending .eyebrow");
    if (eyebrow) eyebrow.textContent = DG.COPY.endingEyebrow;

    U.$(".pause-card h3").textContent = DG.COPY.pauseTitle;
    U.$("#btn-resume").textContent = DG.COPY.pauseResume;
    U.$("#btn-mute-pause").textContent = DG.COPY.pauseMute;
    U.$("#btn-quit").textContent = DG.COPY.pauseQuit;
    U.$("#quit-confirm").textContent = DG.COPY.pauseConfirm;
    U.$("#ctl-hint").textContent = DG.U.isTouch ? DG.COPY.hintTouch : DG.COPY.hintKeys;
    U.$("#btn-mute-story").setAttribute("aria-label", "音乐开关");
  }

  function bindButtons() {
    function click(sel, fn) {
      var b = U.$(sel);
      if (b) U.on(b, "click", function (e) {
        DG.Audio.unlock();
        DG.Audio.sfx("click");
        fn(e);
      });
    }
    click("#btn-open", function () { go("choice"); });
    click("#btn-story", function () { go("story"); });
    click("#btn-game", function () { go("game"); });
    click("#btn-story-to-game", function () { go("game"); });
    click("#btn-story-ending", function () {
      enterEnding({ plain: true, stars: 0, deaths: 0, guardianUsed: false });
    });
    click("#btn-story-home", function () { go("title"); });
    click("#btn-replay", function () { go("game"); });
    click("#btn-reread", function () { go("story"); });
    click("#btn-home", function () { go("title"); });

    var muteBtn = U.$("#btn-mute-story");
    if (muteBtn) U.on(muteBtn, "click", function () {
      DG.HUD.toggleMute();
    });
    var blowBtn = U.$("#btn-blow");
    if (blowBtn) U.on(blowBtn, "click", function (e) {
      e.stopPropagation();
      DG.Audio.unlock();
      blow();
    });
    var cakeCanvas = U.$("#cake");
    if (cakeCanvas) U.on(cakeCanvas, "click", function () { blow(); });
    var skip = U.$("#btn-skip-blow");
    if (skip) U.on(skip, "click", function () { blow(true); });

    window.addEventListener("keydown", function (e) {
      if (screen !== "ending") return;
      if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        blow();
      }
    });
  }

  function updateReturning() {
    var cleared = U.Save.get("dg_cleared", "0") === "1";
    var el = U.$("#title-returning");
    if (el) el.hidden = !cleared;
  }

  function go(name, opts) {
    if (switching || name === screen) return;
    switching = true;
    if (fadeEl) fadeEl.classList.add("show");
    setTimeout(function () {
      if (screen === "game" && name !== "game") {
        DG.Game.resume();
        DG.Game.stop();
      }
      applyScreen(name, opts || {});
      if (fadeEl) fadeEl.classList.remove("show");
      setTimeout(function () { switching = false; }, 340);
    }, 320);
  }

  function applyScreen(name, opts) {
    var old = document.getElementById("screen-" + screen);
    if (old) old.classList.remove("is-active");
    screen = name;
    var next = document.getElementById("screen-" + name);
    if (next) next.classList.add("is-active");
    if (next && next.scrollTo) { try { next.scrollTop = 0; } catch (e) {} }
    document.body.classList.toggle("in-game", name === "game");

    if (name === "title") {
      updateReturning();
      DG.Audio.playMusic("dream");
      window.scrollTo(0, 0);
    } else if (name === "choice") {
      DG.Audio.playMusic("dream");
      window.scrollTo(0, 0);
    } else if (name === "story") {
      buildStory();
      DG.Audio.playMusic("dream");
      window.scrollTo(0, 0);
    } else if (name === "game") {
      if (next) next.classList.add("is-active");
      DG.Game.startRun();
    } else if (name === "ending") {
      prepareEnding(opts);
      DG.Audio.playMusic("ending");
      window.scrollTo(0, 0);
    }
  }

  function enterEnding(stats) {
    go("ending", stats || { plain: true });
  }

  // ----- 故事页 -----
  function buildStory() {
    if (storyBuilt) return;
    var body = U.$("#story-body");
    if (!body) return;
    var html = "";
    for (var i = 0; i < DG.STORY.length; i++) {
      var ch = DG.STORY[i];
      html += '<section class="chapter" id="' + ch.id + '">';
      html += '<div class="chapter-sep" aria-hidden="true">✦</div>';
      html += '<h3>' + U.t(ch.title) + "</h3>";
      for (var p = 0; p < ch.paragraphs.length; p++) {
        var text = U.t(ch.paragraphs[p]);
        var cls = (ch.highlight && U.t(ch.highlight) === text) ? ' class="hl"' : "";
        html += "<p" + cls + ">" + text + "</p>";
      }
      html += "</section>";
    }
    body.innerHTML = html;

    var chapters = body.querySelectorAll(".chapter");
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) {
            en.target.classList.add("in");
            io.unobserve(en.target);
          }
        });
      }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
      chapters.forEach(function (c) { io.observe(c); });
    } else {
      chapters.forEach(function (c) { c.classList.add("in"); });
    }
    storyBuilt = true;
  }

  // ----- 结局页 -----
  var ending = {
    stats: { stars: 0, deaths: 0, guardianUsed: false, plain: false },
    blown: false,
    candles: [],
    candleT: 0,
    blowT: 0,
    letterShown: false,
    confettiT: 0,
    revealed: false
  };

  function prepareEnding(opts) {
    var stats = opts && opts.stars !== undefined ? opts : { stars: 0, deaths: 0, plain: true };
    ending.stats = stats;
    ending.allFlowers = !stats.plain && (stats.flowers || 0) >= (DG.TOTAL_FLOWERS || 6);
    ending.blown = false;
    ending.blowT = 0;
    ending.letterShown = false;
    ending.revealed = false;
    ending.confettiT = 0;
    ending.candles = [];
    var n = C.candleCount;
    for (var i = 0; i < n; i++) ending.candles.push(true);

    var letter = U.$("#ending-letter");
    if (letter) {
      letter.hidden = true;
      letter.classList.remove("show");
    }
    var blowArea = U.$("#blow-area");
    if (blowArea) blowArea.classList.remove("done");
    var skipBtn = U.$("#btn-skip-blow");
    if (skipBtn) skipBtn.hidden = false;

    // 统计行
    var statsEl = U.$("#ending-stats");
    if (statsEl) statsEl.hidden = !!stats.plain;
    var flowerStat = U.$("#stat-flowers");
    if (flowerStat) flowerStat.hidden = true;
    if (!stats.plain) {
      U.$("#stat-stars").textContent = U.fmt(DG.COPY.statStars, stats.stars);
      var d = stats.deaths;
      U.$("#stat-deaths").textContent = d === 0 ? DG.COPY.statDeaths0 :
        (d === 1 ? DG.COPY.statDeaths1 : U.fmt(DG.COPY.statDeathsN, d));
      var fl = stats.flowers || 0;
      if (fl > 0 && flowerStat) {
        flowerStat.hidden = false;
        flowerStat.textContent = U.fmt(DG.COPY.statFlowers, fl);
      }
    }

    // 蛋糕画布
    var cv = U.$("#cake");
    if (cv) {
      cv.width = 288;
      cv.height = 288;
      var c2 = cv.getContext("2d");
      c2.imageSmoothingEnabled = false;
    }
    var confettiCv = U.$("#confetti");
    if (confettiCv) {
      confettiCv.width = window.innerWidth;
      confettiCv.height = window.innerHeight;
    }
    ending.confettiPieces = [];
    updateReturning();
  }

  function blow(skipAnim) {
    if (screen !== "ending" || ending.blown) return;
    ending.blown = true;
    DG.Audio.sfx("blow");
    var blowArea = U.$("#blow-area");
    var skipBtn = U.$("#btn-skip-blow");
    if (skipBtn) skipBtn.hidden = true;

    var n = ending.candles.length;
    for (var i = 0; i < n; i++) {
      (function (idx) {
        setTimeout(function () {
          if (!ending.blown) return;
          if (ending.candles[idx]) {
            ending.candles[idx] = false;
            if (idx === n - 1) {
              if (blowArea) blowArea.classList.add("done");
              var tip = U.$("#blow-tip");
              if (tip) tip.textContent = "蜡烛灭了，愿望会记得。";
            }
          }
        }, skipAnim ? 0 : 220 * (idx + 1));
      })(i);
    }

    var revealDelay = skipAnim ? 200 : 220 * n + 800;
    setTimeout(function () {
      if (screen !== "ending") return;
      revealLetter();
      burstConfetti();
      DG.Audio.playMusic("ending");
    }, revealDelay);
  }

  function revealLetter() {
    if (ending.letterShown) return;
    ending.letterShown = true;
    var letter = U.$("#ending-letter");
    if (letter) {
      letter.hidden = false;
      void letter.offsetWidth;
      letter.classList.add("show");
    }
    // 让页面滚到信的位置（温和）
    var card = U.$("#ending-letter");
    if (card && window.innerHeight < card.getBoundingClientRect().top + 200) {
      setTimeout(function () {
        try { card.scrollIntoView({ behavior: U.reducedMotion ? "auto" : "smooth", block: "start" }); } catch (e) {}
      }, 420);
    }
  }

  // ----- 彩带 -----
  function burstConfetti() {
    var cv = U.$("#confetti");
    if (!cv) return;
    cv.width = window.innerWidth;
    cv.height = window.innerHeight;
    var ctx = cv.getContext("2d");
    ending.confettiT = 0;
    ending.confettiPieces = [];
    if (U.reducedMotion) {
      // 静态星光渐显
      for (var s = 0; s < 60; s++) {
        ending.confettiPieces.push({
          x: Math.random() * cv.width,
          y: Math.random() * cv.height * 0.8,
          vx: 0, vy: 0, rot: 0, vr: 0,
          w: 2, h: 2, life: 3.2,
          color: Math.random() < 0.5 ? "#ffe9a3" : "#8fe3d0"
        });
      }
      return;
    }
    var colors = ["#ffe9a3", "#ffc857", "#8fe3d0", "#ff9fb1", "#f6f1e7", "#4b3f8f"];
    for (var i = 0; i < 150; i++) {
      ending.confettiPieces.push({
        x: Math.random() * cv.width,
        y: -20 - Math.random() * cv.height * 0.6,
        vx: (Math.random() * 2 - 1) * 60,
        vy: 80 + Math.random() * 140,
        rot: Math.random() * Math.PI,
        vr: (Math.random() * 2 - 1) * 4,
        w: 3 + Math.random() * 4,
        h: 2 + Math.random() * 3,
        life: 6,
        color: colors[Math.floor(Math.random() * colors.length)]
      });
    }
  }

  // ----- 每帧动画 -----
  var lastTime = 0;
  function tick(dt) {
    if (screen === "title" && titleStars) {
      titleStars.update(dt);
      titleStars.draw();
    }
    if (screen === "ending") {
      drawEndingCake(dt);
      drawConfetti(dt);
    }
  }

  function drawEndingCake(dt) {
    var cv = U.$("#cake");
    if (!cv) return;
    var ctx = cv.getContext("2d");
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.imageSmoothingEnabled = false;
    var n = ending.candles.length;
    var lit = ending.candles.slice();
    // 熄灭动画中的小幅衰减
    DG.Art.drawCake(ctx, 0, 0, 3, {
      candleCount: n,
      lit: lit,
      time: (performance.now() / 1000) % 1000
    });
    if (ending.allFlowers) {
      ctx.save();
      ctx.scale(3, 3);
      var xs = [7, 23, 39, 55, 71];
      for (var i = 0; i < xs.length; i++) {
        DG.Art.draw(ctx, "flower", xs[i], 84 + (i % 2) * 2, {
          frame: i % 2,
          alpha: 0.95
        });
      }
      ctx.restore();
    }
  }

  function drawConfetti(dt) {
    var cv = U.$("#confetti");
    if (!cv || !ending.confettiPieces || !ending.confettiPieces.length) return;
    var ctx = cv.getContext("2d");
    ctx.clearRect(0, 0, cv.width, cv.height);
    var alive = 0;
    for (var i = 0; i < ending.confettiPieces.length; i++) {
      var p = ending.confettiPieces[i];
      p.life -= dt;
      if (p.life <= 0) continue;
      alive++;
      p.vy += (U.reducedMotion ? 0 : 60) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      ctx.save();
      ctx.globalAlpha = Math.min(1, p.life);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    }
    if (alive === 0) {
      ctx.clearRect(0, 0, cv.width, cv.height);
      ending.confettiPieces = [];
    }
  }

  // ----- 标题星野 -----
  var titleStars = null;

  function Starfield(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext("2d");
    this.stars = [];
    this.meteors = [];
    this.meteorTimer = 6;
    this.t = 0;
    this.resize();
    this.build();
    var self = this;
    window.addEventListener("resize", U.throttle(function () { self.resize(); self.build(); }, 200));
  }
  Starfield.prototype.resize = function () {
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.cv.width = Math.floor(this.w * dpr);
    this.cv.height = Math.floor(this.h * dpr);
    this.cv.style.width = this.w + "px";
    this.cv.style.height = this.h + "px";
    this.dpr = dpr;
  };
  Starfield.prototype.build = function () {
    this.stars = [];
    var count = Math.round(Math.min(140, (this.w * this.h) / 8000));
    for (var i = 0; i < count; i++) {
      this.stars.push({
        x: Math.random() * this.w,
        y: Math.random() * this.h * 0.9,
        layer: Math.random() < 0.4 ? 1 : 0,
        size: Math.random() < 0.18 ? 2 : 1,
        phase: Math.random() * Math.PI * 2,
        speed: 0.4 + Math.random() * 1.2
      });
    }
  };
  Starfield.prototype.update = function (dt) {
    this.t += dt;
    if (U.reducedMotion) return;
    this.meteorTimer -= dt;
    if (this.meteorTimer <= 0) {
      this.meteorTimer = 8 + Math.random() * 7;
      this.meteors.push({
        x: Math.random() * this.w * 0.8,
        y: Math.random() * this.h * 0.35,
        vx: 260 + Math.random() * 120,
        vy: 90 + Math.random() * 40,
        life: 1.4
      });
    }
    for (var i = this.meteors.length - 1; i >= 0; i--) {
      var m = this.meteors[i];
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.life -= dt;
      if (m.life <= 0) this.meteors.splice(i, 1);
    }
  };
  Starfield.prototype.draw = function () {
    var ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);
    for (var i = 0; i < this.stars.length; i++) {
      var s = this.stars[i];
      var tw = U.reducedMotion ? 0.7 : 0.45 + 0.55 * Math.abs(Math.sin(this.t * s.speed + s.phase));
      ctx.globalAlpha = 0.25 + tw * 0.6;
      ctx.fillStyle = s.layer ? "#ffe9a3" : "#f6f1e7";
      var drift = U.reducedMotion ? 0 : Math.sin(this.t * 0.06 * s.speed + s.phase) * 6;
      ctx.fillRect(Math.round(s.x + drift), Math.round(s.y), s.size, s.size);
    }
    ctx.globalAlpha = 1;
    for (var m = 0; m < this.meteors.length; m++) {
      var me = this.meteors[m];
      var a = Math.min(1, me.life / 0.6);
      var grd = ctx.createLinearGradient(me.x, me.y, me.x - 90, me.y - 30);
      grd.addColorStop(0, "rgba(255,233,163," + (0.9 * a) + ")");
      grd.addColorStop(1, "rgba(255,233,163,0)");
      ctx.strokeStyle = grd;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(me.x, me.y);
      ctx.lineTo(me.x - 90, me.y - 30);
      ctx.stroke();
    }
  };

  function initStarfield() {
    var cv = document.getElementById("stars-title");
    if (cv) titleStars = new Starfield(cv);
    titleStars && titleStars.draw();
  }

  function isEndingBlown() { return ending.blown; }

  return {
    init: init,
    initStarfield: initStarfield,
    go: go,
    enterEnding: enterEnding,
    tick: tick,
    blow: blow,
    isEndingBlown: isEndingBlown,
    get screen() { return screen; }
  };
})();
