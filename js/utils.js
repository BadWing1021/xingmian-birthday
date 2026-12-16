// js/utils.js — 数学、缓动、随机、DOM 与文案替换工具
DG.U = (function () {
  var C = DG.CONFIG;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function approach(v, target, step) {
    if (v < target) return Math.min(v + step, target);
    if (v > target) return Math.max(v - step, target);
    return target;
  }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function randInt(a, b) { return Math.floor(rand(a, b + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function chance(p) { return Math.random() < p; }
  function sign(v) { return v < 0 ? -1 : v > 0 ? 1 : 0; }
  function dist(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }
  function dist2(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; }
  function aabb(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }
  function smoothstep(t) { return t * t * (3 - 2 * t); }
  function easeOut(t) { return 1 - (1 - t) * (1 - t); }

  // 文案占位符替换：{{name}} {{sender}} {{year}} {{boss}} {{cake}} {{world}}
  function t(str) {
    if (!str) return "";
    return String(str)
      .replace(/\{\{name\}\}/g, C.recipientName)
      .replace(/\{\{sender\}\}/g, C.senderName)
      .replace(/\{\{year\}\}/g, String(C.year))
      .replace(/\{\{boss\}\}/g, C.bossName)
      .replace(/\{\{cake\}\}/g, C.cakeName)
      .replace(/\{\{world\}\}/g, C.worldName);
  }

  function fmt(str, n) { return String(str).replace(/\{n\}/g, String(n)); }

  // localStorage 安全读写（隐私模式下会抛错）
  var Save = {
    get: function (key, fallback) {
      try {
        var v = window.localStorage.getItem(key);
        return v === null ? fallback : v;
      } catch (e) { return fallback; }
    },
    set: function (key, value) {
      try { window.localStorage.setItem(key, String(value)); } catch (e) {}
    }
  };

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  // 事件快捷绑定
  function on(el, type, fn, opts) {
    if (!el) return;
    el.addEventListener(type, fn, opts || false);
  }

  // 触屏设备判断（同时兼容笔与粗略指针）
  var isTouch = false;
  try {
    isTouch = ("ontouchstart" in window) ||
      (window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
  } catch (e) {}

  var reducedMotion = false;
  try {
    reducedMotion = window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch (e) {}

  // 轻量节流
  function throttle(fn, ms) {
    var last = 0, timer = null, lastArgs = null;
    return function () {
      var now = Date.now();
      lastArgs = arguments;
      if (now - last >= ms) {
        last = now;
        fn.apply(null, lastArgs);
      } else if (!timer) {
        timer = setTimeout(function () {
          timer = null;
          last = Date.now();
          fn.apply(null, lastArgs);
        }, ms - (now - last));
      }
    };
  }

  return {
    clamp: clamp, lerp: lerp, approach: approach, rand: rand, randInt: randInt,
    pick: pick, chance: chance, sign: sign, dist: dist, dist2: dist2,
    aabb: aabb, smoothstep: smoothstep, easeOut: easeOut,
    t: t, fmt: fmt, Save: Save, $: $, $$: $$, on: on,
    isTouch: isTouch, reducedMotion: reducedMotion, throttle: throttle
  };
})();
