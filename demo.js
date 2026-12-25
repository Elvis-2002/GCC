// Sample data with the same functions as data.js.
import { matches, searchWords } from "./logic.js";
const h = 3600e3, now = Date.now();
const names = ["Sample Preacher", "Guest Preacher"], cats = ["Sunday Service", "Bible Study"];
const b = (id, title, status, startAt, extra = {}) => ({ id, title, status, startAt,
  description: "Sample entry for previewing the layout.", preacher: names[0], category: cats[0], series: "",
  videoId: status === "scheduled" ? "" : "M7lc1UVf-VE", ...extra });
export const upcoming = [
  b("u1", "Sunday Service", "scheduled", now + 50 * h, { featured: true }),
  b("u2", "Midweek Prayers", "scheduled", now + 120 * h)];
const videos = Array.from({ length: 30 }, (_, i) => {
  const v = b("p" + i, `Sample Sermon ${i + 1}`, "ended", now - (i + 2) * 70 * h,
    { sermon: true, featured: i % 9 === 0, preacher: names[i % 2], category: cats[i % 3 ? 0 : 1] });
  return { ...v, words: searchWords(v) };
});
export async function page(filters, cursor = 0) {
  const found = videos.filter(v => matches(v, filters)), from = cursor || 0;
  return { items: found.slice(from, from + 12), cursor: from + 12, done: from + 12 >= found.length };
}
export const video = async id => videos.find(v => v.id === id) || null;
export const meta = async () => ({ preachers: names, categories: cats });
export async function subscribe(onFeed) { onFeed({ upcoming }); }
