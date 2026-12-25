import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, collection, doc, getDoc, onSnapshot, writeBatch, setDoc }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";
import { youtubeId, waNumber, buildFeed, publicVideo, CATEGORIES, toMs, eatInput, formatDate } from "./logic.js";

const app = initializeApp(firebaseConfig), auth = getAuth(app), db = getFirestore(app);
const $ = id => document.getElementById(id);
const form = $("form");
let all = [], editing = null, busy = false, stopList = null;
form.elements.category.append(...CATEGORIES.map(c => new Option(c, c)));

const notice = msg => { $("notice").textContent = msg; $("notice").hidden = !msg; };

// Live copy of the private records: the first load reads each once, later only changes.
function load() {
  stopList?.();
  return new Promise((resolve, reject) => {
    stopList = onSnapshot(collection(db, "gtv_broadcasts"), snap => {
      all = snap.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => b.startAt - a.startAt);
      render(); resolve();
    }, e => { notice("Cannot read broadcasts: " + e.code); reject(e); });
  });
}

// Writes the changed records and their public copies together. Nothing is ever deleted from gtv_broadcasts.
async function commit(changes = []) {
  if (busy) return false;
  busy = true; notice("Saving…");
  try {
    const next = new Map(all.map(b => [b.id, b]));
    changes.forEach(b => next.set(b.id, b));
    const { feed, meta } = buildFeed([...next.values()]);
    const batch = writeBatch(db);
    for (const b of changes) {
      const { id, ...data } = b;
      batch.set(doc(db, "gtv_broadcasts", id), data);
      const pub = publicVideo(b), before = all.find(x => x.id === id);
      if (pub) batch.set(doc(db, "gtv_videos", id), pub);
      else if (before && publicVideo(before)) batch.delete(doc(db, "gtv_videos", id)); // unpublishes the copy only
    }
    batch.set(doc(db, "gtv_public", "feed"), feed);
    batch.set(doc(db, "gtv_public", "meta"), meta);
    await batch.commit();
    notice("Saved.");
    return true;
  } catch (e) { notice("Not saved: " + (e.code || e.message)); return false; }
  finally { busy = false; }
}

// Rebuilds every public copy from the private records (safe to repeat).
async function republish() {
  notice("Refreshing…");
  try {
    for (let i = 0; i < all.length; i += 400) {
      const batch = writeBatch(db);
      all.slice(i, i + 400).forEach(b => {
        const pub = publicVideo(b);
        if (pub) batch.set(doc(db, "gtv_videos", b.id), pub);
      });
      await batch.commit();
    }
    if (await commit()) notice("Public pages refreshed.");
  } catch (e) { notice("Not refreshed: " + (e.code || e.message)); }
}

async function backup() {
  const screen = (await getDoc(doc(db, "gtv_public", "screen"))).data() || {};
  const blob = new Blob([JSON.stringify({ savedAt: new Date().toISOString(), broadcasts: all, screen }, null, 2)], { type: "application/json" });
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "glory-tv-backup.json" });
  a.click();
}

function reset() { editing = null; form.reset(); $("formTitle").textContent = "New broadcast"; }

const screenForm = $("screenForm");
async function saveScreen(e) {
  e?.preventDefault();
  const f = screenForm.elements;
  if (f.prayer.value.trim() && !waNumber(f.prayer.value)) return notice("Check the WhatsApp number.");
  try {
    await setDoc(doc(db, "gtv_public", "screen"),
      { caption: f.caption.value.trim(), ticker: f.ticker.value.trim(), logo: f.logo.value.trim(),
        prayer: f.prayer.value.trim(), mtn: f.mtn.value.trim(), airtel: f.airtel.value.trim() });
    notice("Screen updated.");
  } catch (err) { notice("Not saved: " + (err.code || err.message)); }
}
screenForm.onsubmit = saveScreen;
$("clearCaption").onclick = () => { screenForm.elements.caption.value = ""; saveScreen(); };
async function loadScreen() {
  const data = (await getDoc(doc(db, "gtv_public", "screen"))).data() || {};
  ["caption", "ticker", "logo", "prayer", "mtn", "airtel"].forEach(k => screenForm.elements[k].value = data[k] || "");
}

function edit(b) {
  editing = b; const f = form.elements;
  f.title.value = b.title; f.start.value = eatInput(b.startAt);
  f.category.value = b.category || "Other"; f.thumbnail.value = b.thumbnail || "";
  f.description.value = b.description; f.preacher.value = b.preacher; f.series.value = b.series;
  f.video.value = b.videoId; f.recording.value = b.recordingId;
  f.featured.checked = b.featured; f.sermon.checked = b.sermon;
  $("formTitle").textContent = "Edit broadcast";
  form.scrollIntoView();
}

form.onsubmit = async e => {
  e.preventDefault();
  const f = form.elements;
  const videoId = f.video.value.trim() ? youtubeId(f.video.value) : "";
  const recordingId = f.recording.value.trim() ? youtubeId(f.recording.value) : "";
  if (videoId === null || recordingId === null) return notice("That is not a valid YouTube video link.");
  const id = editing?.id || doc(collection(db, "gtv_broadcasts")).id;
  const ok = await commit([{ id, status: editing?.status || "draft", hidden: !!editing?.hidden,
    category: f.category.value, thumbnail: f.thumbnail.value.trim(),
    title: f.title.value.trim(), startAt: toMs(f.start.value),
    description: f.description.value.trim(), preacher: f.preacher.value.trim(),
    series: f.series.value.trim(), videoId, recordingId,
    featured: f.featured.checked, sermon: f.sermon.checked }]);
  if (ok) reset();
};

function setStatus(b, status) {
  if (status === "live" && !b.videoId) return notice("Add the YouTube livestream link first (Edit).");
  if (status === "ended" && !confirm(`End "${b.title}"?`)) return;
  const changes = [{ ...b, status }];
  // Only one broadcast can be live: going live ends any other.
  if (status === "live") all.filter(x => x.status === "live" && x.id !== b.id)
    .forEach(x => changes.push({ ...x, status: "ended" }));
  commit(changes).then(ok => { if (ok && editing?.id === b.id) reset(); });
}

const actions = {
  draft: [["Publish", "scheduled"]],
  scheduled: [["Go live", "live"], ["Unpublish", "draft"]],
  live: [["End broadcast", "ended"]],
  ended: [["Go live again", "live"]]
};

function render() {
  const text = $("find").value.trim().toLowerCase(), showHidden = $("showHidden").checked;
  const shown = all.filter(b => (showHidden || !b.hidden) &&
    [b.title, b.preacher].join(" ").toLowerCase().includes(text)).slice(0, 50);
  $("list").replaceChildren(...shown.map(b => {
    const card = document.createElement("div"); card.className = "card";
    const badge = Object.assign(document.createElement("span"),
      { className: "badge " + b.status, textContent: b.status.toUpperCase() + (b.hidden ? " · HIDDEN" : "") });
    const h = Object.assign(document.createElement("h3"), { textContent: b.title });
    const when = Object.assign(document.createElement("div"), { className: "muted", textContent: formatDate(b.startAt) });
    const row = document.createElement("div"); row.className = "actions";
    const add = (text, onclick, cls = "") =>
      row.append(Object.assign(document.createElement("button"), { textContent: text, onclick, className: cls }));
    if (b.hidden) add("Restore", () => commit([{ ...b, hidden: false }]), "primary");
    else actions[b.status].forEach(([text, s]) => add(text, () => setStatus(b, s), "primary"));
    add("Edit", () => edit(b));
    if (!b.hidden) add("Hide", () => {
      if (b.status === "live") return notice("End the broadcast before hiding it.");
      if (confirm(`Hide "${b.title}" from visitors? You can restore it later.`)) commit([{ ...b, hidden: true }]);
    }, "danger");
    card.append(badge, h, when, row);
    return card;
  }));
}
$("find").oninput = render;
$("showHidden").onchange = render;

$("login").onsubmit = async e => {
  e.preventDefault(); notice("");
  const f = e.target.elements;
  try { await signInWithEmailAndPassword(auth, f.email.value, f.password.value); }
  catch { notice("Sign-in failed. Check the email and password."); }
};
$("clearForm").onclick = reset;
$("republish").onclick = republish;
$("backup").onclick = () => backup().catch(e => notice("Backup failed: " + (e.code || e.message)));
$("logout").onclick = () => signOut(auth);

onAuthStateChanged(auth, async user => {
  $("panel").hidden = true; $("login").hidden = !!user;
  if (!user) { stopList?.(); stopList = null; return; }
  try {
    // Screen check only; the Firestore rules are what actually protect the data.
    if (!(await getDoc(doc(db, "gtv_admins", user.uid))).exists()) throw new Error("not admin");
    await load();
    await loadScreen();
    $("panel").hidden = false; notice("");
  } catch {
    notice(`This account is not a Glory TV admin. UID: ${user.uid}`);
    $("login").hidden = false;
    await signOut(auth);
  }
});
