// All viewer database access. Each page of the archive costs at most 12 reads.
import { firebaseConfig } from "./firebase-config.js";
import { serverFilter, monthRange } from "./logic.js";

const V = "https://www.gstatic.com/firebasejs/10.12.2/";
const PAGE = 12;
let ready;
const connect = () => (ready ||= (async () => {
  const { initializeApp } = await import(V + "firebase-app.js");
  const fs = await import(V + "firebase-firestore.js");
  return { fs, db: fs.getFirestore(initializeApp(firebaseConfig)) };
})().catch(e => { ready = null; throw e; }));

export async function page(filters, cursor) {
  const { fs, db } = await connect();
  const parts = [], only = serverFilter(filters), range = monthRange(filters.month);
  if (only) parts.push(fs.where(...only));
  if (range) parts.push(fs.where("startAt", ">=", range[0]), fs.where("startAt", "<", range[1]));
  parts.push(fs.orderBy("startAt", "desc"));
  if (cursor) parts.push(fs.startAfter(cursor));
  parts.push(fs.limit(PAGE));
  const snap = await fs.getDocs(fs.query(fs.collection(db, "gtv_videos"), ...parts));
  return { items: snap.docs.map(d => ({ ...d.data(), id: d.id })), cursor: snap.docs.at(-1), done: snap.size < PAGE };
}

export async function video(id) {
  const { fs, db } = await connect();
  const d = await fs.getDoc(fs.doc(db, "gtv_videos", id));
  return d.exists() ? { ...d.data(), id: d.id } : null;
}

export async function meta() {
  const { fs, db } = await connect();
  return (await fs.getDoc(fs.doc(db, "gtv_public", "meta"))).data() || {};
}

// Live listeners; paused while the page is hidden.
export async function subscribe(onFeed, onScreen, onError) {
  const { fs, db } = await connect();
  let stops = [];
  const listen = () => {
    stops.forEach(s => s()); stops = [];
    if (document.hidden) return;
    stops = [["feed", onFeed], ["screen", onScreen]].map(([name, fn]) =>
      fs.onSnapshot(fs.doc(db, "gtv_public", name), snap => fn(snap.data() || {}), onError));
  };
  document.addEventListener("visibilitychange", listen);
  listen();
}
