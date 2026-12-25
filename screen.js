// The TV-style frame: logo bar above the video, subtitle and ticker below it.
// Nothing is placed on top of the YouTube player.
import { waNumber } from "./logic.js";

let screen = {};
const make = (tag, className, text = "") => Object.assign(document.createElement(tag), { className, textContent: text });
const safeLogo = url => (/^(https:\/\/|icons\/)/.test(url || "") ? url : "icons/logo.png");

// "Prayer request" and "Give" appear under a live service once their numbers are saved.
export function liveActions() {
  const box = make("div", "live-actions"), row = make("div", "actions");
  const pray = make("a", "btn primary pray", "🙏 Send a prayer request");
  pray.target = "_blank";
  pray.rel = "noopener";
  const give = make("button", "give", "💛 Give");
  const panel = make("div", "give-panel");
  panel.hidden = true;
  give.onclick = () => (panel.hidden = !panel.hidden);
  row.append(pray, give);
  box.append(row, panel);
  return box;
}

function applyActions() {
  document.querySelectorAll(".live-actions").forEach(box => {
    const q = s => box.querySelector(s), number = waNumber(screen.prayer);
    q(".pray").hidden = !number;
    if (number) q(".pray").href = "https://wa.me/" + number + "?text=" +
      encodeURIComponent("Praise God! I am watching Glory TV. Please pray with me about: ");
    const lines = [["MTN Mobile Money", screen.mtn], ["Airtel Money", screen.airtel]].filter(l => l[1]);
    q(".give").hidden = !lines.length;
    if (!lines.length) q(".give-panel").hidden = true;
    q(".give-panel").replaceChildren(...lines.map(([name, value]) => make("p", "", name + ": " + value)),
      make("p", "muted", "Check the account name shows Glory of Christ Church before you confirm."));
  });
}

export function applyScreen(data) {
  if (data) screen = data;
  applyActions();
  document.querySelectorAll(".tv").forEach(tv => {
    const q = s => tv.querySelector(s);
    q(".tv-logo").src = safeLogo(screen.logo);
    const caption = q(".tv-caption");
    caption.textContent = screen.caption || "";
    caption.hidden = tv.dataset.live !== "1" || !screen.caption;
    const ticker = q(".tv-ticker"), words = ticker.firstChild, text = screen.ticker || "";
    ticker.hidden = !text;
    if (words.textContent !== text) {
      words.textContent = text;
      words.style.animationDuration = Math.max(12, text.length / 6) + "s";
    }
  });
}

const isFull = tv => document.fullscreenElement === tv || tv.classList.contains("tv-max");
const label = () => document.querySelectorAll(".tv").forEach(tv =>
  tv.querySelector(".tv-full").textContent = isFull(tv) ? "✕ Exit full screen" : "⛶ Full screen");

// Real full screen where the browser allows it; otherwise (e.g. iPhone) fill the page.
async function setFull(tv, on) {
  if (on) {
    try {
      await tv.requestFullscreen();
      await window.screen.orientation?.lock?.("landscape").catch(() => {});
    } catch { if (!document.fullscreenElement) tv.classList.add("tv-max"); }
  } else {
    tv.classList.remove("tv-max");
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
  }
  label();
}
document.addEventListener("fullscreenchange", label);
document.addEventListener("keydown", e => {
  if (e.key === "Escape") document.querySelectorAll(".tv-max").forEach(tv => setFull(tv, false));
});

export function tvFrame(video, live) {
  const tv = make("div", "tv");
  tv.dataset.live = live ? "1" : "0";
  const bar = make("div", "tv-bar"), logo = make("img", "tv-logo");
  logo.alt = "Church logo";
  bar.append(logo, make("strong", "", "GLORY TV"));
  if (live) bar.append(make("span", "badge live", "LIVE"));
  const full = make("button", "tv-full", "⛶ Full screen");
  full.onclick = () => setFull(tv, !isFull(tv));
  bar.append(full);
  const ticker = make("div", "tv-ticker");
  ticker.append(make("span", ""));
  tv.append(bar, video, make("div", "tv-caption"), ticker);
  return tv;
}
