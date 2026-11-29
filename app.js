// cheerlights.github.io: the page follows the live CheerLights color, and shows the current version of each project.
// Both are additions: the page reads fine without them.
"use strict";

const FEED = "https://wss.cheerlights.com";  // CheerLights Live: JSON over Server-Sent Events
const SPEC = "https://raw.githubusercontent.com/cheerlights/cheerlights-spec/main/cheerlights.json";
const DARK_INK = "#16181d", LIGHT_INK = "#f3f1e8";
const $ = (id) => document.getElementById(id);
let shown = null;

// WCAG relative luminance and contrast, to pick the ink that reads best on the live color.
function luminance(hex) {
  const c = hex.slice(1).match(/../g).map((h) => parseInt(h, 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

function show({ color, hex }) {
  if (!/^#[0-9a-f]{6}$/i.test(hex || "")) return;
  const name = color || hex;
  const root = document.documentElement.style;
  root.setProperty("--live", hex);
  root.setProperty("--live-ink", contrast(hex, DARK_INK) >= contrast(hex, LIGHT_INK) ? DARK_INK : LIGHT_INK);
  $("now").innerHTML = 'Right now, the CheerLights color is <strong></strong> <span class="hex"></span>.';
  $("now").querySelector("strong").textContent = name;
  $("now").querySelector(".hex").textContent = hex;
  document.title = `CheerLights is ${name}`;
  if (name + hex !== shown) {
    shown = name + hex;
    const bulb = document.createElement("span");
    bulb.textContent = "";
    bulb.style.color = hex;
    const string = $("string");
    string.appendChild(bulb);
    if (string.children.length > 60) string.firstChild.remove();
  }
}

// EventSource reconnects by itself after a network blip or a server restart.
function follow() {
  const feed = new EventSource(FEED);
  feed.onmessage = (e) => {
    try { show(JSON.parse(e.data)); } catch { /* not JSON: ignore */ }
    $("status").textContent = "This page is the color itself, live from wss.cheerlights.com. Each bulb is a color this page has seen.";
  };
  feed.onerror = () => {
    $("status").textContent = navigator.onLine
      ? "Reconnecting to wss.cheerlights.com…"
      : "You are offline. The color shown is the last one this page received.";
  };
}

// The version of each library and project, from cheerlights-spec, so the page stays current after a release.
async function versions() {
  try {
    const spec = await (await fetch(SPEC)).json();
    const all = [...(spec.libraries || []), ...(spec.projects || [])];
    document.querySelectorAll("[data-version]").forEach((el) => {
      const item = all.find((x) => x.id === el.dataset.version);
      if (item && item.version) el.textContent = item.version;
    });
  } catch {
    // Offline or blocked: the versions written in the page stay.
  }
}

document.querySelectorAll("[data-copy]").forEach((button) => {
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText($(button.dataset.copy).textContent);
      button.textContent = "Copied";
    } catch {
      button.textContent = "Select and copy";
    }
    setTimeout(() => { button.textContent = "Copy"; }, 2000);
  });
});

follow();
versions();
