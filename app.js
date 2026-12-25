import { CHANNEL_URL } from "./firebase-config.js";
import { formatDate, countdown, googleCalendar, icsFile, matches, CATEGORIES } from "./logic.js";
import { tvFrame, applyScreen, liveActions } from "./screen.js";
import { player } from "./player.js";

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
// The opening animation plays once per visit; tap to skip.
const splash = $("splash");
try {
  if (params.has("embed") || sessionStorage.getItem("gtv-splash")) splash.hidden = true;
  sessionStorage.setItem("gtv-splash", "1");
} catch {}
splash.onclick = () => (splash.hidden = true);
if (params.has("embed")) $("top").hidden = true;

let feed = { live: [], upcoming: [] }, source, tab = "upcoming", stageKey = "";
let selected = params.get("b"), chosen = null, generation = 0, metaData = null;
const pages = new Map(); // results already fetched, so switching tabs costs nothing

// All text is set with textContent, never innerHTML, so titles cannot inject code.
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids.filter(Boolean));
  return n;
};
const videoOf = b => (b.status === "ended" && b.recordingId) || b.videoId;
const watchUrl = id => "https://www.youtube.com/watch?v=" + id;

function share(b) {
  const url = new URL(location.href);
  url.search = "?b=" + encodeURIComponent(b.id);
  const text = `${b.status === "live" ? "LIVE NOW: " : ""}${b.title} on Glory TV\n${url}`;
  return el("a", { className: "btn", textContent: "Share on WhatsApp", target: "_blank",
    rel: "noopener", href: "https://wa.me/?text=" + encodeURIComponent(text) });
}

// iPhone and iPad open a calendar file; everything else opens Google Calendar.
function remind(b) {
  const link = el("a", { className: "btn primary", textContent: "⏰ Remind me",
    href: googleCalendar(b), target: "_blank", rel: "noopener" });
  if (/iPhone|iPad|iPod/.test(navigator.userAgent)) {
    link.href = URL.createObjectURL(new Blob([icsFile(b)], { type: "text/calendar" }));
    link.download = "glory-tv.ics";
  }
  return link;
}

const labels = { live: "● LIVE NOW", scheduled: "UPCOMING", ended: "ENDED" };
function card(b, { big = false, pick = false } = {}) {
  const c = el("article", { className: "card" });
  if (big && b.status !== "scheduled" && videoOf(b)) c.append(tvFrame(player(b), b.status === "live"));
  if (!big && b.thumbnail) c.append(el("img", { className: "thumb", src: b.thumbnail, alt: "", loading: "lazy" }));
  c.append(...[
    el("span", { className: "badge " + b.status, textContent: labels[b.status] }),
    b.featured ? el("span", { className: "badge", textContent: "★ Featured" }) : null,
    el(big ? "h2" : "h3", { textContent: b.title }),
    el("div", { className: "muted", textContent:
      [formatDate(b.startAt), b.preacher, b.category, b.series].filter(Boolean).join(" · ") }),
    b.description ? el("p", { textContent: b.description }) : null].filter(Boolean));
  if (b.status === "scheduled") {
    const t = el("p", { textContent: countdown(b.startAt) });
    t.dataset.until = b.startAt;
    c.append(t);
  }
  if (big && b.status === "live") c.append(liveActions());
  const actions = el("div", { className: "actions" });
  const id = videoOf(b);
  if (pick && id && b.status === "ended") actions.append(el("button", { className: "primary",
    textContent: "Watch", onclick: () => { chosen = b; selected = b.id; renderStage(); scrollTo({ top: 0 }); } }));
  if (id) actions.append(el("a", { className: "btn", textContent: "Watch on YouTube",
    href: watchUrl(id), target: "_blank", rel: "noopener" }));
  if (b.status === "scheduled" && b.startAt > Date.now()) actions.append(remind(b));
  actions.append(share(b));
  c.append(actions);
  return c;
}

function renderStage() {
  const b = [...feed.live, ...feed.upcoming].find(x => x.id === selected) ||
    (chosen?.id === selected ? chosen : null) || feed.live[0] ||
    feed.upcoming.find(x => x.featured) || feed.upcoming[0];
  const key = JSON.stringify(b || null);
  if (key === stageKey) return; // do not restart a playing video
  stageKey = key;
  if (b) { $("stage").replaceChildren(card(b, { big: true })); return applyScreen(); }
  $("stage").replaceChildren(el("div", { className: "card" },
    el("h2", { textContent: "No broadcast right now" }),
    el("p", { textContent: "Check the schedule or watch a previous service." }),
    CHANNEL_URL ? el("a", { className: "btn", href: CHANNEL_URL, textContent: "Our YouTube channel" }) : null));
}

function fill(select, label, values) {
  const current = select.value;
  select.replaceChildren(new Option(label, ""), ...values.map(v => new Option(v, v)));
  select.value = current;
}

const filters = () => tab !== "sermons" ? {} : { sermon: true, text: $("q").value.trim(), preacher: $("preacher").value,
  category: $("category").value, month: $("month").value, featured: $("featured").checked };

// Fetch pages until there is something new to show (bounded to protect the free plan).
async function loadMore(state, f) {
  let found = 0;
  for (let i = 0; i < 4 && !state.done && found < 6; i++) {
    const r = await source.page(f, state.cursor);
    const good = r.items.filter(v => matches(v, f));
    state.items.push(...good); found += good.length;
    state.cursor = r.cursor; state.done = r.done;
  }
}

const note = text => el("p", { className: "muted", textContent: text });
async function renderList(more = false) {
  const mine = ++generation;
  document.querySelectorAll("[data-tab]").forEach(t => t.ariaSelected = String(t.dataset.tab === tab));
  $("filters").hidden = tab !== "sermons";
  if (tab === "upcoming") {
    return $("list").replaceChildren(...(feed.upcoming.length
      ? feed.upcoming.map(i => card(i)) : [note("Nothing to show yet.")]));
  }
  if (tab === "sermons" && !metaData) {
    metaData = {};
    source.meta().then(m => {
      metaData = m;
      fill($("preacher"), "All preachers", m.preachers || []);
      fill($("category"), "All categories", CATEGORIES);
    }).catch(() => { metaData = null; });
  }
  const f = filters(), key = JSON.stringify([tab, f]);
  const state = pages.get(key) || { items: [], cursor: null, done: false };
  const draw = () => {
    const nodes = state.items.map(i => card(i, { pick: true }));
    if (!nodes.length) nodes.push(note(state.done ? "Nothing to show yet." : "No matches so far."));
    if (!state.done) nodes.push(el("button", { textContent: "Load more", onclick: () => renderList(true) }));
    $("list").replaceChildren(...nodes);
  };
  if (pages.has(key) && !more) return draw();
  if (!more) $("list").replaceChildren(note("Loading…"));
  else $("list").lastChild.disabled = true;
  try {
    await loadMore(state, f);
    pages.set(key, state);
    if (mine === generation) draw();
  } catch {
    if (mine === generation) $("list").replaceChildren(note("Could not load. Check your connection."),
      el("button", { textContent: "Try again", onclick: () => renderList() }));
  }
}

document.querySelectorAll("[data-tab]").forEach(t => t.onclick = () => { tab = t.dataset.tab; renderList(); });
let typing;
$("q").oninput = () => { clearTimeout(typing); typing = setTimeout(renderList, 500); };
["preacher", "category", "month", "featured"].forEach(id => $(id).onchange = () => renderList());
setInterval(() => document.querySelectorAll("[data-until]").forEach(
  n => n.textContent = countdown(Number(n.dataset.until))), 1000);

function notice(msg) { $("notice").textContent = msg; $("notice").hidden = !msg; }
function update(data) {
  const wasLive = feed.live[0]?.id;
  feed = { live: [], upcoming: [], ...data };
  if (wasLive && feed.live[0]?.id !== wasLive) {
    pages.clear(); metaData = null;
    notice("The live service has ended. The recording will appear under Previous.");
  } else notice("");
  renderStage();
  if (tab === "upcoming") renderList();
}
addEventListener("offline", () => notice("You are offline. The video and schedule will not update."));
addEventListener("online", () => notice(""));

async function start() {
  // index.html?demo=1 previews with sample data and no Firebase.
  source = await import(params.has("demo") ? "./demo.js" : "./data.js");
  // A shared link to an old broadcast: read just that one record.
  if (selected) source.video(selected).then(v => { if (v) { chosen = v; renderStage(); } }).catch(() => {});
  await source.subscribe(update, applyScreen,
    () => notice("Cannot reach Glory TV. Check your connection and reload."));
}
start().catch(() => notice("Glory TV could not load. Check your connection and reload."));
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
