// js/dialogue.js — 气泡对白系统与台词表
DG.LINES = {
  D01: { speaker: "sender", text: "醒啦？欢迎来到{{world}}。", duration: 2.5 },
  D02: { speaker: "sender", text: "用 ← → 走路，空格跳。打怪的事，交给我。", duration: 3.5 },
  D03: { speaker: "sender", text: "你就负责一件事——别走丢。", duration: 2.8 },
  D04: { speaker: "sender", text: "别怕，站我前面就好。", duration: 2.5 },
  D05: { speaker: "sender", text: "看，星屑很漂亮吧。", duration: 2.5 },
  D06: { speaker: "sender", text: "这里的光，会记得每一个愿望。", duration: 3 },
  D07: { speaker: "sender", text: "这家伙有点硬。我来。", duration: 2.5 },
  D08: { speaker: "sender", text: "别怕。", duration: 1.2 },
  D09: { speaker: "sender", text: "接住你了。我在呢。", duration: 2.5 },
  D10: { speaker: "sender", text: "守护模式「一直在线」，已开启。", duration: 3 },
  D11: { speaker: "sender", text: "云上面，就是那个家伙的老巢。", duration: 3 },
  D12: { speaker: "boss", text: "生日，不过是普通的一天。", duration: 2.6 },
  D13: { speaker: "sender", text: "对今天过生日的人来说，不是。", duration: 2.6 },
  D14: { speaker: "boss", text: "那就让今天，也一起忘掉吧。", duration: 2.6 },
  D15: { speaker: "boss", text: "忘了，就轻松了。", duration: 2.6 },
  D16: { speaker: "sender", text: "雾要落下来了，跟着我。", duration: 2.5 },
  D17: { speaker: "boss", text: "为什么……你们还记得？", duration: 2.6 },
  D18: { speaker: "sender", text: "最后一下。一起。", duration: 2.2 },
  D19: { speaker: "boss", text: "原来被记住的生日……是这种味道。", duration: 3.2 },
  D20: { speaker: "sender", text: "我们赢了。……你看，天上。", duration: 3.2 },
  D21: { speaker: "sender", text: "生日快乐，{{name}}。", duration: 3 },
  D22: { speaker: "sender", text: "走慢点也没关系，今天不用赶时间。", duration: 3 },
  DUO: { speaker: "sender", text: "一起。", duration: 1.6 },
  F01: { speaker: "sender", text: "这朵花，是你睡着的时候开的。", duration: 3.8 },
  F02: { speaker: "sender", text: "梦里的花不会谢。就像我记性很好。", duration: 3.8 },
  F03: { speaker: "sender", text: "摘一朵吧，它不疼。", duration: 3.6 },
  F04: { speaker: "sender", text: "你看，连森林都在为你开花。", duration: 3.8 },
  F05: { speaker: "sender", text: "这朵是给你的。别问为什么。", duration: 3.8 },
  F06: { speaker: "sender", text: "最后一朵了。梦也在偷偷偏爱你。", duration: 3.8 },
  F07: { speaker: "sender", text: "六朵都齐了。……你这个人，连花都招得动。", duration: 4.2 },
  D23: { speaker: "boss", text: "原来，被记住……是这么吵的一件事。", duration: 3.2 },
  D24: { speaker: "sender", text: "它要动真格了。站稳。", duration: 2.8 },
  D25: { speaker: "boss", text: "那就把整个梦，一起吞掉。", duration: 3.4 },
  D26: { speaker: "sender", text: "翅膀借你。跳两次之后，再按一次跳。", duration: 3.6 },
  D27: { speaker: "sender", text: "灰霾守卫。它比之前那些硬。", duration: 3.2 },
  D28: { speaker: "sender", text: "捡起来。那是它守的东西。", duration: 2.8 },
  D29: { speaker: "sender", text: "神圣之剑。……现在，换你教它什么叫记住。", duration: 3.8 },
  D30: { speaker: "sender", text: "它急了。别站在正面。", duration: 2.6 },
  D31: { speaker: "sender", text: "我们不能倒在这里。", duration: 2.8 },
  D32: { speaker: "sender", text: "让我们给他最后一击！", duration: 2.6 },
  D33: { speaker: "sender", text: "翅膀长出来了。……还挺像个天使。", duration: 3.4 }
};

DG.Dialogue = (function () {
  var root = null;
  var queue = [];
  var current = null;
  var seen = {};
  var el = null, nameEl = null, textEl = null;
  var lastSpeaker = null, lastText = null;

  function init(bubblesEl) {
    root = bubblesEl;
    el = document.createElement("div");
    el.className = "bubble";
    nameEl = document.createElement("span");
    nameEl.className = "bubble-name";
    textEl = document.createElement("span");
    textEl.className = "bubble-text";
    el.appendChild(nameEl);
    el.appendChild(textEl);
    el.style.display = "none";
    el.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      e.stopPropagation();
      skip();
    });
    root.appendChild(el);
  }

  function reset() {
    queue.length = 0;
    current = null;
    seen = {};
    if (el) el.style.display = "none";
  }

  function speakerName(key) {
    if (key === "boss") return "灰霾";
    return DG.CONFIG.senderName;
  }

  function push(line) {
    if (!line) return;
    queue.push({
      speaker: line.speaker,
      text: DG.U.t(line.text),
      duration: line.duration || 2.6,
      remain: 0,
      shown: false
    });
  }

  // 每局只播一次；已播过返回 false
  function line(id, opts) {
    if (!DG.LINES[id]) return false;
    if (seen[id]) return false;
    seen[id] = true;
    push(DG.LINES[id]);
    return true;
  }

  function hasSeen(id) { return !!seen[id]; }

  // 插队：清空队列，让最重要的那句立刻出现
  function pushNow(line) {
    queue.length = 0;
    if (current) current.remain = Math.min(current.remain, 0.05);
    push(line);
  }

  function show(next) {
    current = next;
    current.remain = current.duration;
    if (el) {
      nameEl.textContent = speakerName(current.speaker);
      textEl.textContent = current.text;
      el.classList.toggle("bubble-boss", current.speaker === "boss");
      el.style.display = "block";
      el.classList.remove("bubble-in");
      // 强制回流以重启动画
      void el.offsetWidth;
      el.classList.add("bubble-in");
      lastSpeaker = current.speaker;
      lastText = current.text;
    }
  }

  function advance() {
    current = null;
    if (queue.length) show(queue.shift());
    else if (el) {
      el.style.display = "none";
      lastSpeaker = null;
    }
  }

  function skip() {
    if (current) {
      current.remain = Math.min(current.remain, 0.15);
    }
  }

  function clear() {
    queue.length = 0;
    current = null;
    if (el) el.style.display = "none";
  }

  function position() {
    if (!current || !el || !root || !DG.Game || !DG.Game.getAnchor) return;
    var anchor = DG.Game.getAnchor(current.speaker);
    if (!anchor) return;
    var p = DG.Game.worldToScreen(anchor.x, anchor.y);
    var frameW = root.clientWidth || 480;
    var w = el.offsetWidth || 200;
    var h = el.offsetHeight || 40;
    var rel = p.x / frameW;
    var left;
    if (rel < 0.38) left = p.x - 10;
    else if (rel > 0.62) left = p.x + 10 - w;
    else left = p.x - w / 2;
    left = DG.U.clamp(left, 6, Math.max(6, frameW - w - 6));
    var top = Math.max(4, p.y - 10 - h);
    el.style.transform = "translate(" + Math.round(left) + "px," + Math.round(top) + "px)";
  }

  function update(dt) {
    if (!current) {
      if (queue.length) show(queue.shift());
      else return;
    }
    current.remain -= dt;
    if (current.remain <= 0) advance();
    else position();
  }

  return {
    init: init, reset: reset, push: push, line: line, hasSeen: hasSeen, pushNow: pushNow,
    update: update, skip: skip, clear: clear,
    get active() { return !!current; }
  };
})();
