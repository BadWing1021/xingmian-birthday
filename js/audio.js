// js/audio.js — WebAudio 程序化芯片音乐与音效（无任何音频文件）
DG.Audio = (function () {
  var ctx = null, master = null, musicGain = null, sfxGain = null, noiseBuf = null;
  var muted = (DG.U.Save.get("dg_muted", "0") === "1");
  var unlocked = false, pendingSong = null, currentSong = null;
  var timer = null, nextStepTime = 0, stepIdx = 0, songDef = null;
  var MASTER_VOL = 0.8, MUSIC_VOL = 0.2, SFX_VOL = 0.35;

  var NOTE_MAP = { C: 0, "C#": 1, D: 2, "D#": 3, E: 4, F: 5, "F#": 6, G: 7, "G#": 8, A: 9, "A#": 10, B: 11 };

  function noteFreq(name) {
    var m = /^([A-G]#?)(-?\d)$/.exec(name);
    if (!m) return 0;
    var midi = (parseInt(m[2], 10) + 1) * 12 + NOTE_MAP[m[1]];
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  // "C4 - - E4" → 数组；"-" 是休止，"C4+E4" 是和弦
  function tokens(str) { return str.trim().split(/\s+/); }
  function hold(note, n) {
    var out = [];
    for (var i = 0; i < n; i++) out.push(i === 0 ? note : "-");
    return out.join(" ");
  }

  // ---------- 乐谱 ----------
  function buildSongs() {
    var bar = function (chord, len) { return hold(chord, len); };
    var dream = {
      bpm: 80, steps: 32, loop: true,
      tracks: [
        { wave: "triangle", gain: 0.09, dur: 2.2, notes:
          bar("C3+G3", 8) + " " + bar("A2+E3", 8) + " " + bar("F2+C3", 8) + " " + bar("G2+D3", 8) },
        { wave: "square", gain: 0.030, dur: 0.22, notes:
          "C5 E5 G5 E5 A4 C5 E5 C5 F4 A4 C5 A4 G4 B4 D5 B4 " +
          "C5 E5 G5 E5 A4 C5 E5 C5 F4 A4 C5 E5 G4 B4 D5 B4" },
        { wave: "sine", gain: 0.075, dur: 0.55, notes:
          "C3 - - - G2 - - - A2 - - - E3 - - - F2 - - - C3 - - - G2 - - - D3 - - -" },
        { wave: "triangle", gain: 0.022, dur: 0.9, notes:
          "- - G5 - - - E5 - - - D5 - - - C5 - - - E5 - - - G5 - - - B4 - - - D5 -" }
      ]
    };
    var boss = {
      bpm: 138, steps: 64, loop: true,
      tracks: [
        { wave: "sawtooth", gain: 0.055, dur: 0.16, notes:
          "A2 A2 A3 A2 F2 F2 F3 F2 D2 D2 D3 D2 E2 E2 E3 E2 " +
          "A2 A2 A3 A2 F2 F2 F3 F2 D2 D2 D3 D2 E2 E3 E2 G2 " +
          "A2 A2 A3 A2 F2 F2 F3 F2 D2 D2 D3 D2 E2 E2 E3 E2 " +
          "A3 A3 A4 A3 F3 F3 F4 F3 D3 D3 D4 D3 E3 G3 B3 E4" },
        { wave: "square", gain: 0.045, dur: 0.22, notes:
          "A4 - C5 - E5 - D5 - C5 - A4 - B4 - G4 - " +
          "A4 - C5 - E5 - G5 - F5 - E5 - D5 - B4 - " +
          "A4 - C5 - E5 - D5 - C5 - B4 - A4 - G4 - " +
          "A4 C5 E5 A5 G5 E5 C5 B4 A4 C5 E5 G5 E5 C5 B4 G4" },
        { wave: "triangle", gain: 0.05, dur: 0.5, notes:
          "A3 - - - - - - - F3 - - - - - - - D3 - - - - - - - E3 - - - - - - - " +
          "A3 - - - - - - - F3 - - - - - - - D3 - - - - - - - E3 - - G3 - B3 - " +
          "A3 - - - - - - - F3 - - - - - - - D3 - - - - - - - E3 - - - - - - - " +
          "A3 - - - - - - - F3 - - - - - - - D3 - - - - - - - E3 - - G3 - B3 -" }
      ]
    };
    var boss2 = {
      bpm: 154, steps: 32, loop: true,
      tracks: [
        { wave: "sawtooth", gain: 0.055, dur: 0.14, notes:
          "A2 A2 A3 A2 F2 F2 F3 F2 D2 D2 D3 D2 E2 E3 E2 G2 " +
          "A2 A2 A3 A2 F2 F2 F3 F2 D2 D2 D3 D2 E2 G2 B2 E3" },
        { wave: "square", gain: 0.05, dur: 0.18, notes:
          "A5 G5 E5 G5 A5 C6 B5 A5 G5 E5 D5 E5 F5 E5 D5 B4 " +
          "A5 G5 E5 G5 A5 C6 E6 D6 C6 B5 A5 G5 E5 D5 B4 A4" },
        { wave: "triangle", gain: 0.05, dur: 0.35, notes:
          "A4 - E4 - A4 - E4 - F4 - C4 - F4 - C4 - " +
          "D4 - A3 - D4 - A3 - E4 - B3 - G4 - B3 -" },
        { wave: "sawtooth", gain: 0.03, dur: 0.9, notes:
          "A2 - - - - - - - F2 - - - - - - - " +
          "D2 - - - - - - - E2 - - - - - - -" }
      ]
    };
    var ending = {
      bpm: 72, steps: 32, loop: true,
      tracks: [
        { wave: "sine", gain: 0.10, dur: 0.9, notes:
          "C5 E5 G5 B4 A4 C5 E5 D5 F4 A4 C5 E5 G4 B4 D5 C5 " +
          "C5 E5 G5 B4 A4 C5 E5 D5 F4 A4 C5 E5 G4 B4 D5 E5" },
        { wave: "triangle", gain: 0.045, dur: 2.4, notes:
          bar("C4+G4", 8) + " " + bar("A3+E4", 8) + " " + bar("F3+C4", 8) + " " + bar("G3+D4", 8) },
        { wave: "sine", gain: 0.05, dur: 0.8, notes:
          "- - C4 - - - E4 - - - G4 - - - E4 - - - A3 - - - C4 - - - E4 - - - D4" }
      ]
    };
    var victory = {
      bpm: 120, steps: 16, loop: false,
      tracks: [
        { wave: "triangle", gain: 0.09, dur: 0.6, notes:
          "C5 E5 G5 C6 E6 G6 C7 - E6 G6 C7 - G6 - E6 -" },
        { wave: "sine", gain: 0.07, dur: 1.4, notes:
          "C4 - - - G3 - - - A3 - - - F3 - - -" }
      ]
    };
    return { dream: dream, boss: boss, boss2: boss2, ending: ending, victory: victory };
  }
  var SONGS = buildSongs();

  // ---------- 初始化 ----------
  function ensureCtx() {
    if (ctx) return true;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : MASTER_VOL;
      master.connect(ctx.destination);
      musicGain = ctx.createGain();
      musicGain.gain.value = MUSIC_VOL;
      musicGain.connect(master);
      sfxGain = ctx.createGain();
      sfxGain.gain.value = SFX_VOL;
      sfxGain.connect(master);
      // 噪声缓冲（2 秒）
      var len = Math.floor(ctx.sampleRate * 2);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      var data = noiseBuf.getChannelData(0);
      for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      return true;
    } catch (e) {
      ctx = null;
      return false;
    }
  }

  function unlock() {
    if (!ensureCtx()) return;
    if (ctx.state === "suspended") {
      ctx.resume().then(function () {
        if (pendingSong) { var s = pendingSong; pendingSong = null; playMusic(s); }
      }).catch(function () {});
    } else if (pendingSong) {
      var s2 = pendingSong; pendingSong = null; playMusic(s2);
    }
    unlocked = true;
  }

  // ---------- 发声基础 ----------
  function tone(wave, freq, when, dur, vol, dest, slideTo) {
    if (!ctx) return;
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(Math.max(20, freq), when);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), when + dur);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(vol, when + Math.min(0.012, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    osc.connect(g);
    g.connect(dest || sfxGain);
    osc.start(when);
    osc.stop(when + dur + 0.03);
  }

  function noise(when, dur, vol, filterFrom, filterTo, dest) {
    if (!ctx || !noiseBuf) return;
    var src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    var f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(filterFrom || 1800, when);
    if (filterTo) f.frequency.exponentialRampToValueAtTime(Math.max(80, filterTo), when + dur);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(vol, when + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    src.connect(f); f.connect(g); g.connect(dest || sfxGain);
    src.start(when);
    src.stop(when + dur + 0.03);
  }

  // ---------- 音效 ----------
  function sfx(name) {
    if (!ctx || muted) return;
    var t = ctx.currentTime + 0.005;
    switch (name) {
      case "jump":
        tone("square", 300, t, 0.1, 0.18, null, 500); break;
      case "attack":
        noise(t, 0.06, 0.16, 2600, 900);
        tone("square", 700, t, 0.05, 0.10, null, 500);
        break;
      case "hit":
        tone("square", 600, t, 0.06, 0.14, null, 400);
        break;
      case "enemyDie":
        noise(t, 0.2, 0.16, 1800, 300); break;
      case "hurt":
        tone("sawtooth", 200, t, 0.16, 0.2, null, 80); break;
      case "shoot":
        tone("sine", 900, t, 0.08, 0.11, null, 1250); break;
      case "pickup":
        tone("sine", 1200, t, 0.1, 0.12);
        tone("sine", 1600, t + 0.04, 0.1, 0.09); break;
      case "revive":
        tone("triangle", noteFreq("C5"), t, 0.3, 0.14);
        tone("triangle", noteFreq("E5"), t + 0.12, 0.3, 0.14);
        tone("triangle", noteFreq("G5"), t + 0.24, 0.5, 0.14);
        noise(t, 0.5, 0.05, 4000, 800);
        break;
      case "guardian":
        ["C5", "E5", "G5", "B5", "D6"].forEach(function (n, i) {
          tone("triangle", noteFreq(n), t + i * 0.09, 0.5, 0.12);
        });
        noise(t, 0.8, 0.04, 5000, 1200);
        break;
      case "bossIn":
        tone("sawtooth", 90, t, 0.6, 0.16, null, 60);
        tone("sawtooth", 66, t + 0.05, 0.6, 0.12, null, 44);
        break;
      case "bossSlam":
        noise(t, 0.3, 0.22, 400, 90);
        tone("sine", 70, t, 0.25, 0.18, null, 40);
        break;
      case "bossWail":
        tone("sawtooth", 210, t, 1.4, 0.13, null, 60);
        tone("sine", 160, t + 0.08, 1.2, 0.09, null, 45);
        noise(t, 1.1, 0.06, 900, 140);
        break;
      case "bossDie":
        noise(t, 1.2, 0.18, 2200, 120);
        tone("sine", noteFreq("C6"), t + 0.3, 0.9, 0.08);
        tone("sine", noteFreq("G6"), t + 0.45, 0.8, 0.06);
        break;
      case "victory":
        ["C5", "E5", "G5", "C6", "E6", "G6"].forEach(function (n, i) {
          tone("triangle", noteFreq(n), t + i * 0.12, 0.7, 0.13);
        });
        break;
      case "blow":
        noise(t, 0.5, 0.16, 1400, 260);
        tone("sine", 420, t, 0.35, 0.05, null, 200);
        break;
      case "bossGrow":
        tone("sawtooth", 55, t, 1.2, 0.16, null, 40);
        tone("sawtooth", 82, t + 0.1, 1.0, 0.10, null, 55);
        noise(t, 1.0, 0.08, 500, 100);
        break;
      case "doubleJump":
        tone("sine", 520, t, 0.1, 0.12, null, 900);
        tone("triangle", 780, t + 0.04, 0.12, 0.08, null, 1100);
        break;
      case "wing":
        tone("sine", 300, t, 0.5, 0.1, null, 820);
        tone("triangle", 600, t + 0.08, 0.4, 0.08, null, 1200);
        noise(t, 0.5, 0.03, 5000, 1500);
        break;
      case "sword":
        tone("triangle", noteFreq("E6"), t, 0.3, 0.1);
        tone("sine", noteFreq("B6"), t + 0.08, 0.45, 0.08);
        noise(t, 0.4, 0.04, 7000, 2000);
        break;
      case "holySwing":
        tone("square", 760, t, 0.07, 0.12, null, 980);
        tone("sine", 1200, t + 0.02, 0.12, 0.07, null, 1600);
        break;
      case "guardDown":
        noise(t, 0.7, 0.2, 900, 120);
        tone("sawtooth", 90, t, 0.6, 0.14, null, 40);
        break;
      case "flower":
        tone("sine", noteFreq("E6"), t, 0.25, 0.09);
        tone("sine", noteFreq("B6"), t + 0.07, 0.3, 0.06);
        break;
      case "resonance":
        ["C5", "E5", "G5", "B5", "D6", "G6"].forEach(function (n, i) {
          tone("triangle", noteFreq(n), t + i * 0.06, 0.8, 0.11);
        });
        noise(t, 1.0, 0.05, 6000, 1200);
        break;
      case "click":
        tone("square", 800, t, 0.04, 0.10); break;
      case "portal":
        tone("sine", 300, t, 0.5, 0.10, null, 700);
        tone("triangle", 450, t + 0.1, 0.5, 0.08, null, 900);
        break;
      default: break;
    }
  }

  // ---------- 音乐序列器 ----------
  function stepDuration() { return 60 / songDef.bpm / 2; } // 八分音符

  function scheduleStep(i, when) {
    var sd = stepDuration();
    for (var ti = 0; ti < songDef.tracks.length; ti++) {
      var tr = songDef.tracks[ti];
      var toks = tr._tokens || (tr._tokens = tokens(tr.notes));
      var tok = toks[i % toks.length];
      if (!tok || tok === "-") continue;
      var parts = tok.split("+");
      for (var p = 0; p < parts.length; p++) {
        var f = noteFreq(parts[p]);
        if (!f) continue;
        var dur = tr.dur || sd * 0.9;
        tone(tr.wave, f, when, dur, tr.gain / Math.max(1, parts.length * 0.6), musicGain);
      }
    }
  }

  function tick() {
    if (!ctx || !songDef) return;
    var sd = stepDuration();
    while (nextStepTime < ctx.currentTime + 0.18) {
      scheduleStep(stepIdx, nextStepTime);
      stepIdx++;
      nextStepTime += sd;
      if (stepIdx >= songDef.steps) {
        if (songDef.loop) {
          stepIdx = 0;
        } else {
          stopMusic();
          return;
        }
      }
    }
  }

  function startScheduler() {
    stopScheduler();
    nextStepTime = ctx.currentTime + 0.08;
    stepIdx = 0;
    timer = setInterval(tick, 40);
    tick();
  }
  function stopScheduler() {
    if (timer) { clearInterval(timer); timer = null; }
  }

  function playMusic(name) {
    var def = SONGS[name];
    if (!def) return;
    if (currentSong === name && timer) return;
    currentSong = name;
    songDef = def;
    if (!ensureCtx() || ctx.state === "suspended") {
      pendingSong = name;
      return;
    }
    startScheduler();
    // 淡入
    try {
      musicGain.gain.cancelScheduledValues(ctx.currentTime);
      musicGain.gain.setValueAtTime(0.0001, ctx.currentTime);
      musicGain.gain.linearRampToValueAtTime(MUSIC_VOL, ctx.currentTime + 0.8);
    } catch (e) {}
  }

  function stopMusic() {
    stopScheduler();
    currentSong = null;
    songDef = null;
    try {
      if (musicGain && ctx) {
        musicGain.gain.cancelScheduledValues(ctx.currentTime);
        musicGain.gain.setValueAtTime(musicGain.gain.value, ctx.currentTime);
        musicGain.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.15);
      }
    } catch (e) {}
  }

  function setMuted(m) {
    muted = !!m;
    DG.U.Save.set("dg_muted", muted ? "1" : "0");
    if (master && ctx) {
      try {
        master.gain.cancelScheduledValues(ctx.currentTime);
        master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
        master.gain.linearRampToValueAtTime(muted ? 0 : MASTER_VOL, ctx.currentTime + 0.15);
      } catch (e) {}
    }
    return muted;
  }

  function toggleMute() { return setMuted(!muted); }
  function isMuted() { return muted; }

  return {
    unlock: unlock, sfx: sfx, playMusic: playMusic, stopMusic: stopMusic,
    setMuted: setMuted, toggleMute: toggleMute, isMuted: isMuted,
    get unlocked() { return unlocked; }
  };
})();
