// Pure helpers (no Firebase, no DOM) so they can be tested.
export function youtubeId(input) {
  const s = String(input || "").trim();
  const ok = id => (/^[A-Za-z0-9_-]{11}$/.test(id || "") ? id : null);
  if (ok(s)) return s;
  let u;
  try { u = new URL(/^https?:\/\//i.test(s) ? s : "https://" + s); } catch { return null; }
  const host = u.hostname.replace(/^(www|m)\./, "");
  const parts = u.pathname.split("/").filter(Boolean);
  if (host === "youtu.be") return ok(parts[0]);
  if (!["youtube.com", "youtube-nocookie.com", "studio.youtube.com"].includes(host)) return null;
  if (u.searchParams.get("v")) return ok(u.searchParams.get("v"));
  if (["live", "embed", "shorts", "video"].includes(parts[0])) return ok(parts[1]);
  return null;
}

// Uganda time (UTC+3, no daylight saving).
export const toMs = local => (local ? Date.parse(local + ":00+03:00") : 0);
export const eatInput = ms => (ms ? new Date(ms + 3 * 3600e3).toISOString().slice(0, 16) : "");
export const formatDate = ms => new Intl.DateTimeFormat("en-GB", {
  timeZone: "Africa/Kampala", weekday: "short", day: "numeric", month: "short",
  year: "numeric", hour: "numeric", minute: "2-digit", hour12: true
}).format(ms) + " EAT";

export function countdown(ms, now = Date.now()) {
  let s = Math.floor((ms - now) / 1000);
  if (s <= 0) return "Starting soon";
  const d = Math.floor(s / 86400); s %= 86400;
  const h = Math.floor(s / 3600); s %= 3600;
  return `${d ? d + "d " : ""}${h}h ${Math.floor(s / 60)}m ${s % 60}s`;
}

// "0700 000000" or "+256 700 000000" -> "256700000000" (what wa.me expects); "" if not usable.
export function waNumber(input) {
  const d = String(input || "").replace(/\D/g, "").replace(/^0/, "256");
  return /^\d{11,15}$/.test(d) ? d : "";
}

// Calendar entries for "Remind me" (assumes a two-hour service).
const stamp = ms => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
export const googleCalendar = b => "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" +
  encodeURIComponent(b.title + " (Glory TV)") + "&dates=" + stamp(b.startAt) + "/" + stamp(b.startAt + 7200e3);
export function icsFile(b) {
  const esc = s => String(s).replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Glory TV//EN", "BEGIN:VEVENT",
    "UID:" + b.id + "@glorytv", "DTSTAMP:" + stamp(Date.now()), "DTSTART:" + stamp(b.startAt),
    "DTEND:" + stamp(b.startAt + 7200e3), "SUMMARY:" + esc(b.title + " (Glory TV)"),
    "BEGIN:VALARM", "TRIGGER:-PT15M", "ACTION:DISPLAY", "DESCRIPTION:Glory TV", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR"].join("\r\n");
}

export const CATEGORIES = ["Sunday Service", "Bible Study", "Prayer Meeting", "Overnight Prayers", "Youth", "Conference", "Special Event", "Other"];
export const thumbOf = b => (/^https:\/\//.test(b.thumbnail || "") ? b.thumbnail
  : (b.recordingId || b.videoId) ? `https://i.ytimg.com/vi/${b.recordingId || b.videoId}/hqdefault.jpg` : "");

const tokens = s => String(s || "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 1);
// Word beginnings stored on each video so the database can search ("gra" finds "Grace").
export function searchWords(b) {
  const out = new Set();
  for (const w of tokens(b.title + " " + b.preacher)) {
    for (let n = 2; n <= Math.min(w.length, 15); n++) out.add(w.slice(0, n));
  }
  return [...out].slice(0, 200);
}

// The public record of one completed broadcast, or null if visitors must not see it.
export function publicVideo(b) {
  const videoId = b.recordingId || b.videoId;
  if (b.status !== "ended" || b.hidden || !videoId) return null;
  return {
    title: b.title || "", description: (b.description || "").slice(0, 500), preacher: b.preacher || "",
    series: b.series || "", category: b.category || "Other", startAt: b.startAt || 0, status: "ended",
    videoId, recordingId: "", thumbnail: thumbOf(b), featured: !!b.featured, sermon: !!b.sermon,
    published: true, words: searchWords(b)
  };
}

export function buildFeed(all) {
  const shown = all.filter(b => !b.hidden);
  const pick = b => ({
    id: b.id, title: b.title || "", description: (b.description || "").slice(0, 500),
    preacher: b.preacher || "", series: b.series || "", category: b.category || "Other",
    startAt: b.startAt || 0, status: b.status, videoId: b.videoId || "", recordingId: "",
    thumbnail: thumbOf(b), featured: !!b.featured
  });
  const unique = key => [...new Set(shown.filter(b => b.status === "ended").map(b => b[key]).filter(Boolean))].sort();
  return {
    feed: {
      live: shown.filter(b => b.status === "live").sort((a, b) => b.startAt - a.startAt).slice(0, 1).map(pick),
      upcoming: shown.filter(b => b.status === "scheduled").sort((a, b) => a.startAt - b.startAt).slice(0, 30).map(pick)
    },
    meta: { preachers: unique("preacher"), categories: unique("category") }
  };
}

// The database applies ONE of these (plus the date range); matches() applies the rest.
export function serverFilter(f) {
  const word = tokens(f.text)[0];
  if (word) return ["words", "array-contains", word.slice(0, 15)];
  if (f.preacher) return ["preacher", "==", f.preacher];
  if (f.category) return ["category", "==", f.category];
  if (f.featured) return ["featured", "==", true];
  if (f.sermon) return ["sermon", "==", true];
  return null;
}
export function monthRange(month) {
  if (!/^\d{4}-\d{2}$/.test(month || "")) return null;
  const [y, m] = month.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return [toMs(month + "-01T00:00"), toMs(next + "-01T00:00")];
}
export function matches(v, f) {
  const range = monthRange(f.month), words = v.words || searchWords(v);
  return tokens(f.text).every(t => words.includes(t.slice(0, 15))) &&
    (!f.preacher || v.preacher === f.preacher) && (!f.category || v.category === f.category) &&
    (!f.featured || v.featured) && (!f.sermon || v.sermon) &&
    (!range || (v.startAt >= range[0] && v.startAt < range[1]));
}
