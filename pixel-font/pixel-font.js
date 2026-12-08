// cheerlights.github.io/pixel-font: CheerLights Pixel on LED panels, lit in the live CheerLights color.
// The glyphs come from the font's own JSON on jsDelivr, pinned to a release, so the page draws exactly what boards draw.
"use strict";
(() => {
  const VERSION = "1.1.0";
  const PREVIOUS = "1.0.0";  // glyphs added since this release are marked new
  const params = new URLSearchParams(location.search);
  const cdn = (v) => `https://cdn.jsdelivr.net/gh/cheerlights/cheerlights-pixel-font@v${v}/dist/`;
  const BASE = params.get("base") || cdn(VERSION);  // ?base= points a local preview at a local dist/ folder
  const FEED = "https://wss.cheerlights.com";        // CheerLights Live: JSON over Server-Sent Events
  const PALETTE = [["red", "#ff0000"], ["green", "#008000"], ["blue", "#0000ff"], ["cyan", "#00ffff"], ["white", "#ffffff"], ["oldlace", "#fdf5e6"],
    ["purple", "#800080"], ["magenta", "#ff00ff"], ["yellow", "#ffff00"], ["orange", "#ffa500"], ["pink", "#ffc0cb"]];
  const OFF = "#252932", WIRE = "#5b606c", DIM = "#6b7180", UNO_RED = "#ff3b2f";
  const MONTHS = [["Jan", 0x2603], ["Feb", 0x2665], ["Mar", 0x2618], ["Apr", 0x1F95A], ["May", 0x1F338], ["Jun", 0x2600],
    ["Jul", 0x1F386], ["Aug", 0x1F525], ["Sep", 0x1F342], ["Oct", 0x1F383], ["Nov", 0x1F56F], ["Dec", 0x1F384]];
  const EMOJI = [0x2764, 0x1F49A, 0x1F49C, 0x2B50, 0x1F30D, 0x2705, 0x26C4, 0x1F3B5, 0x1F341, 0x1F319, 0x274C, 0x1F387];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (id) => document.getElementById(id);
  const hex4 = (c) => "U+" + c.toString(16).toUpperCase().padStart(4, "0");
  const isPrivate = (c) => c >= 0xE000 && c <= 0xF8FF;

  let live = { name: "oldlace", hex: "#fdf5e6", known: false };
  let font = null;
  const onLive = [];

  // In a local preview the web fonts come from the same place as the glyphs.
  if (params.get("base")) {
    for (const [family, file] of [["CheerLights Pixel", "CheerLightsPixel-Regular"], ["CheerLights Pixel LED", "CheerLightsPixelLED-Regular"]]) {
      new FontFace(family, `url(${BASE}fonts/${file}.woff2)`).load().then((f) => document.fonts.add(f)).catch(() => {});
    }
  }

  // ---- The font ----
  async function loadFont() {
    const json = await (await fetch(BASE + "cheerlights-pixel.json")).json();
    const byCode = new Map(json.glyphs.map((g) => [g.code, g]));
    const aliasTo = new Map(Object.entries(json.aliases || {}).map(([a, b]) => [Number(a), Number(b)]));
    let previous = null;
    try { previous = new Set((await (await fetch(cdn(PREVIOUS) + "cheerlights-pixel.json")).json()).glyphs.map((g) => g.code)); } catch { /* no marks */ }
    return { json, byCode, aliasTo, ignored: new Set(json.ignored || []), previous };
  }
  const glyphFor = (cp) => font.byCode.get(cp) || font.byCode.get(font.aliasTo.get(cp));

  // Lay text out as the font does: one dark column between glyphs, none between two that join.
  function layout(text) {
    const cols = [], owner = [], missing = [];
    let prev = null;
    for (const ch of text) {
      const cp = ch.codePointAt(0);
      if (font.ignored.has(cp)) continue;
      const g = glyphFor(cp);
      if (!g) { if (!missing.includes(ch)) missing.push(ch); continue; }
      if (prev && !(prev.join && g.join)) { cols.push(0); owner.push(-1); }
      for (const c of g.columns) { cols.push(c); owner.push(g.code); }
      prev = g;
    }
    return { cols, owner, missing };
  }

  // ---- Drawing LEDs ----
  // A board is a grid of colors (null is dark); paint() draws it as round LEDs or square pixels.
  const board = (w, h) => ({ w, h, px: new Array(w * h).fill(null) });
  function blit(b, cols, x0, y0, color) {
    cols.forEach((c, i) => {
      const x = x0 + i;
      if (x < 0 || x >= b.w) return;
      for (let r = 0; r < 8; r++) if ((c >> r) & 1 && y0 + r < b.h) b.px[(y0 + r) * b.w + x] = typeof color === "function" ? color(i, r) : color;
    });
  }
  // A lit LED reads brighter than its color on a screen, so dark colors such as green #008000 are lifted toward white.
  const tones = new Map();
  function ledTone(hex) {
    if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
    if (!tones.has(hex)) {
      const c = hex.slice(1).match(/../g).map((h) => parseInt(h, 16));
      tones.set(hex, "#" + c.map((v) => Math.round(v + (255 - v) * 0.22).toString(16).padStart(2, "0")).join(""));
    }
    return tones.get(hex);
  }
  function paint(cv, b, pitch, shape = "round") {
    const dpr = window.devicePixelRatio || 1;
    const w = b.w * pitch, h = b.h * pitch;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      cv.style.width = w + "px"; cv.style.height = h + "px";
    }
    const x = cv.getContext("2d");
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.clearRect(0, 0, w, h);
    for (let row = 0; row < b.h; row++) for (let col = 0; col < b.w; col++) {
      const lit = b.px[row * b.w + col];
      x.fillStyle = lit ? ledTone(lit) : OFF;
      if (shape === "square") x.fillRect(col * pitch + pitch * 0.07, row * pitch + pitch * 0.07, pitch * 0.86, pitch * 0.86);
      else { x.beginPath(); x.arc(col * pitch + pitch / 2, row * pitch + pitch / 2, pitch * 0.38, 0, Math.PI * 2); x.fill(); }
    }
  }
  function glyphCanvas(cv, cp, color, pitch = 6) {
    const g = glyphFor(cp);
    const b = board(Math.max(g.columns.length, 1), 8);
    blit(b, g.columns, 0, 0, color);
    paint(cv, b, pitch);
  }

  // ---- Scrolling signs ----
  // Each scroller shows `width` columns of its text and steps one column at a time, like the firmware does.
  const scrollers = [];
  function scroller(cv, opts) {
    const s = { cv, visible: true, pos: 0, last: 0, cols: [], ...opts };
    s.refresh = () => {
      const { cols } = layout(s.text());
      s.cols = [...cols, ...new Array(Math.max(s.gap ?? s.width(), 4)).fill(0)];
      s.draw();
    };
    s.draw = () => {
      const w = s.width(), b = board(w, 8);
      const view = [];
      for (let i = 0; i < w; i++) view.push(s.cols.length ? s.cols[(s.pos + i) % s.cols.length] : 0);
      blit(b, view, 0, 0, s.color());
      paint(cv, b, s.pitch(), s.shape || "round");
    };
    new IntersectionObserver(([e]) => { s.visible = e.isIntersecting; }).observe(cv);
    scrollers.push(s);
    return s;
  }
  function tick(t) {
    for (const s of scrollers) {
      if (!s.visible || !s.cols.length || t - s.last < s.speed) continue;
      s.last = t;
      s.pos = (s.pos + 1) % s.cols.length;
      s.draw();
    }
    requestAnimationFrame(tick);
  }

  // ---- The page's pieces ----
  const fitPitch = (el, columns, lo, hi) => Math.max(lo, Math.min(hi, Math.floor((el.clientWidth || 600) / columns)));

  function hero() {
    const cv = $("hero-sign"), wrap = cv.parentElement;
    const pitch = () => (wrap.clientWidth > 900 ? 12 : wrap.clientWidth > 560 ? 9 : 6);
    return scroller(cv, {
      text: () => `CheerLights Pixel ♥ ${live.known ? `Right now the color is ${live.name} ✨ ` : ""}Zoë, Müller, Łódź, Ștefan ★ ${["☃", "🎄", "🎃", "🍂", "☀"].join(" ")}`,
      width: () => Math.floor(wrap.clientWidth / pitch()), pitch, color: () => live.hex, speed: 55,
    });
  }

  let tryColor = "live", tryShape = "round";
  function drawTry() {
    const input = $("try-text"), cv = $("try-sign");
    const { cols, missing } = layout(input.value);
    const box = cv.parentElement.clientWidth - 20;
    const pitch = Math.max(6, Math.min(16, Math.floor(box / Math.max(cols.length + 2, 40))));
    const b = board(Math.max(cols.length + 2, Math.floor(box / pitch)), 8);
    blit(b, cols, 1, 0, tryColor === "live" ? live.hex : tryColor);
    paint(cv, b, pitch, tryShape);
    $("try-missing").textContent = missing.length ? "Not in the font yet: " + missing.join(" ") : "";
  }
  function tryIt() {
    $("try-colors").innerHTML = '<button type="button" class="live-chip" data-c="live" aria-pressed="true">Live color</button>' +
      PALETTE.map(([n, h]) => `<button type="button" data-c="${h}" aria-label="${n}" aria-pressed="false" style="background:${h}"></button>`).join("");
    $("try-colors").addEventListener("click", (e) => {
      const btn = e.target.closest("button"); if (!btn) return;
      tryColor = btn.dataset.c;
      for (const b of $("try-colors").querySelectorAll("button")) b.setAttribute("aria-pressed", String(b === btn));
      drawTry();
    });
    document.querySelectorAll("[data-shape]").forEach((btn) => btn.addEventListener("click", () => {
      tryShape = btn.dataset.shape;
      document.querySelectorAll("[data-shape]").forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      drawTry();
    }));
    $("try-text").addEventListener("input", drawTry);
    new ResizeObserver(drawTry).observe($("try-sign").parentElement);
    onLive.push(() => { if (tryColor === "live") drawTry(); });
    drawTry();
  }

  function matrices() {
    const strip = $("strip");
    scroller(strip, {
      text: () => "Hello from CheerLights ♥ Zoë's tree is lit 🎄 ¡Feliz año! ",
      width: () => 32, pitch: () => fitPitch(strip.parentElement, 32, 8, 40), color: () => live.hex, speed: 70,
    });
    scroller($("grid8"), { text: () => live.name + " ", width: () => 8, gap: 4, pitch: () => 18, color: () => live.hex, speed: 110 });
    scroller($("unoR4"), { text: () => live.name + " ", width: () => 12, gap: 4, pitch: () => 13, color: () => UNO_RED, speed: 100, shape: "square" });
  }

  function terminal() {
    const draw = () => {
      const { cols } = layout("CheerLights ♥");
      const shapes = { "00": " ", "10": "▀", "01": "▄", "11": "█" };
      const lines = [];
      for (let y = 0; y < 8; y += 2) lines.push(cols.map((c) => shapes[`${(c >> y) & 1}${(c >> (y + 1)) & 1}`]).join(""));
      $("blocks").textContent = lines.join("\n").replace(/\n+$/, "");
    };
    draw();
  }

  // The string of lights: wire in gray, each bulb in a color; a new bulb in the live color hangs on the left.
  const bulbs = PALETTE.map((p) => p[1]);
  function drawString() {
    const cv = $("string"), wrap = cv.parentElement;
    const g = font.byCode.get(0xE002);
    if (!g) return;
    const pitch = wrap.clientWidth > 700 ? 10 : 7;
    const n = Math.max(4, Math.floor(wrap.clientWidth / pitch / g.columns.length));
    const b = board(n * g.columns.length, 8);
    for (let i = 0; i < n; i++) blit(b, g.columns, i * g.columns.length, 0, (c, r) => (r < 3 ? WIRE : bulbs[i % bulbs.length]));
    paint(cv, b, pitch);
  }

  function names() {
    $("names").innerHTML = PALETTE.map(([n]) => `<div><canvas role="img" aria-label="${n}" data-name="${n}"></canvas></div>`).join("");
    for (const cv of $("names").querySelectorAll("canvas")) {
      const [n, h] = PALETTE.find((p) => p[0] === cv.dataset.name);
      const { cols } = layout(n);
      const light = font.byCode.get(0xE000).columns;
      const b = board(Math.max(cols.length, light.length), 17);
      blit(b, light, Math.floor((b.w - light.length) / 2), 0, h);
      blit(b, cols, Math.floor((b.w - cols.length) / 2), 9, h);
      paint(cv, b, 4);
    }
  }

  function months() {
    const now = new Date().getMonth();
    $("months").innerHTML = MONTHS.map(([m], i) => `<div class="${i === now ? "now" : ""}"><canvas role="img" aria-label="${m}"></canvas>${m}</div>`).join("");
    const draw = () => $("months").querySelectorAll("canvas").forEach((cv, i) => glyphCanvas(cv, MONTHS[i][1], i === now ? live.hex : DIM, 5));
    draw();
    onLive.push(draw);
  }

  function emoji() {
    const list = EMOJI.filter((cp) => font.aliasTo.has(cp));
    $("emoji").innerHTML = list.map((cp) => `<div>${String.fromCodePoint(cp)}${cp < 0x1F000 ? "️" : ""}<span aria-hidden="true">→</span><canvas data-cp="${font.aliasTo.get(cp)}" role="img" aria-label="${font.byCode.get(font.aliasTo.get(cp)).name}"></canvas></div>`).join("");
    const draw = () => $("emoji").querySelectorAll("canvas").forEach((cv) => glyphCanvas(cv, Number(cv.dataset.cp), live.hex, 4));
    draw();
    onLive.push(draw);
  }

  function footerString() {
    const n = 24;
    $("footer-string").innerHTML = Array.from({ length: n }, (_, i) => `<span style="color:${PALETTE[i % PALETTE.length][1]}">&#xE002;</span>`).join("");
  }

  // ---- Every glyph ----
  const BLOCKS = [
    ["Symbols", "Lights, seasons, weather, and signs.", (c) => c > 0x212F],
    ["Basic Latin", "Printable ASCII.", (c) => c < 0x80],
    ["Latin-1 Supplement", "Accented letters and signs.", (c) => c >= 0x80 && c <= 0xFF],
    ["Latin Extended-A", "More accented letters, for names like Łódź and Dvořák.", (c) => c >= 0x100 && c <= 0x17F],
    ["Latin Extended-B", "Romanian Ș, ș, Ț, and ț.", (c) => c >= 0x180 && c <= 0x24F],
    ["Punctuation and the Euro", "Dashes, quotes, bullets, and €.", (c) => c >= 0x2000 && c <= 0x212F],
  ];
  const isNew = (g) => font.previous && !font.previous.has(g.code);
  function glyphs() {
    const total = font.json.glyphs.length;
    const added = font.json.glyphs.filter(isNew).length;
    $("glyph-summary").textContent = `All ${total} glyphs in CheerLights Pixel ${font.json.version}, lit as they show on an LED panel.` +
      (added === 1 ? ` The one added since ${PREVIOUS} is marked new.` : added ? ` The ${added} added since ${PREVIOUS} are marked new.` : "") + " Click one to add it to Try It above.";
    if (added) $("glyph-new-label").textContent = added === 1 ? `Only the one new in ${font.json.version}` : `Only the ${added} new in ${font.json.version}`;
    else $("glyph-new").parentElement.hidden = true;
    const render = () => {
      const q = $("glyph-find").value.trim().toLowerCase();
      const onlyNew = $("glyph-new").checked;
      const pick = (g) => (!onlyNew || isNew(g)) && (!q || g.name.toLowerCase().includes(q) || hex4(g.code).toLowerCase().includes(q) || g.char === q);
      let shown = 0;
      $("glyph-blocks").innerHTML = BLOCKS.map(([title, note, test]) => {
        const all = font.json.glyphs.filter((g) => test(g.code));
        const vis = all.filter(pick);
        shown += vis.length;
        if (!vis.length) return "";
        return `<div class="block"><h3 class="pixel">${title}</h3><p>${note} ${all.length} glyphs.</p><div class="grid">` +
          vis.map((g) => `<button type="button" class="glyph${isNew(g) ? " new" : ""}" data-cp="${g.code}">${isNew(g) ? '<span class="tag">new</span>' : ""}` +
            `<canvas aria-hidden="true"></canvas><span class="cp">${hex4(g.code)}</span><span class="nm"></span></button>`).join("") + "</div></div>";
      }).join("") || '<p class="loading">No glyph matches that.</p>';
      for (const btn of $("glyph-blocks").querySelectorAll(".glyph")) {
        const g = font.byCode.get(Number(btn.dataset.cp));
        btn.querySelector(".nm").textContent = isPrivate(g.code) ? g.name : `${g.char} ${g.name}`;
        btn.setAttribute("aria-label", `${g.name}, ${hex4(g.code)}${isNew(g) ? ", new" : ""}`);
      }
      paintGlyphs();
      $("glyph-count").textContent = `${shown} of ${total} shown`;
    };
    const paintGlyphs = () => $("glyph-blocks").querySelectorAll(".glyph").forEach((btn) => glyphCanvas(btn.querySelector("canvas"), Number(btn.dataset.cp), live.hex, 6));
    $("glyph-find").addEventListener("input", render);
    $("glyph-new").addEventListener("change", render);
    $("glyph-blocks").addEventListener("click", (e) => {
      const btn = e.target.closest(".glyph"); if (!btn) return;
      const input = $("try-text");
      input.value += String.fromCodePoint(Number(btn.dataset.cp));
      drawTry();
      $("try").scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
    });
    onLive.push(paintGlyphs);
    render();
  }

  // ---- Tabs and copy buttons ----
  function tabs() {
    const list = [...document.querySelectorAll('[role="tab"]')];
    const select = (tab) => {
      for (const t of list) {
        const on = t === tab;
        t.setAttribute("aria-selected", String(on));
        t.tabIndex = on ? 0 : -1;
        $(t.getAttribute("aria-controls")).hidden = !on;
      }
    };
    list.forEach((t, i) => {
      t.addEventListener("click", () => select(t));
      t.addEventListener("keydown", (e) => {
        const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        if (!step) return;
        const next = list[(i + step + list.length) % list.length];
        select(next); next.focus();
      });
    });
  }
  document.querySelectorAll("[data-copy]").forEach((button) => {
    button.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText($(button.dataset.copy).textContent); button.textContent = "Copied"; }
      catch { button.textContent = "Select and copy"; }
      setTimeout(() => { button.textContent = "Copy"; }, 2000);
    });
  });

  // ---- The live color ----
  function setLive({ color, hex }) {
    if (!/^#[0-9a-f]{6}$/i.test(hex || "")) return;
    const changed = hex.toLowerCase() !== live.hex.toLowerCase() || !live.known;
    live = { name: color || hex, hex, known: true };
    document.documentElement.style.setProperty("--live", hex);
    document.documentElement.style.setProperty("--live-led", ledTone(hex));
    $("live-line").textContent = `The lit LEDs are ${live.name}, the CheerLights color right now. When anyone changes it, this page changes with CheerLights lights around the world.`;
    if (changed && font) {
      bulbs.unshift(hex);
      if (bulbs.length > 64) bulbs.pop();
      drawString();
      for (const s of scrollers) s.refresh();
      for (const f of onLive) f();
    }
  }
  function follow() {
    try {
      const feed = new EventSource(FEED);
      feed.onmessage = (e) => { try { setLive(JSON.parse(e.data)); } catch { /* not JSON */ } };
      feed.onerror = () => { if (!live.known) $("live-line").textContent = "Finding the live CheerLights color…"; };
    } catch {
      $("live-line").textContent = "This browser cannot follow the live color, so the LEDs show oldlace.";
    }
  }

  // ---- Start ----
  tabs();
  footerString();
  loadFont().then((f) => {
    font = f;
    hero(); tryIt(); matrices(); terminal(); names(); months(); emoji(); glyphs();
    drawString();
    new ResizeObserver(() => { drawString(); for (const s of scrollers) s.draw(); }).observe(document.body);
    for (const s of scrollers) s.refresh();
    if (!reduced) requestAnimationFrame(tick);
    follow();
  }).catch(() => {
    $("glyph-blocks").innerHTML = '<p class="loading">The glyphs could not load here. See them in the font\'s <a href="https://github.com/cheerlights/cheerlights-pixel-font/blob/main/docs/glyphs.md">glyph list</a> instead.</p>';
    follow();
  });
})();
