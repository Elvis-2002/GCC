// YouTube player with plain-language messages shown below it (never on top of it).
// It listens to YouTube only, so playback causes no database requests.
let api;
const loadApi = () => (api ||= new Promise((resolve, reject) => {
  window.onYouTubeIframeAPIReady = () => resolve(window.YT);
  const s = document.createElement("script");
  s.src = "https://www.youtube.com/iframe_api";
  s.onerror = () => { api = null; reject(new Error("blocked")); };
  document.head.append(s);
}));
const make = (tag, props) => Object.assign(document.createElement(tag), props);

export function player(b) {
  const id = (b.status === "ended" && b.recordingId) || b.videoId, live = b.status === "live";
  const wrap = make("div", { className: "player-wrap" }), box = make("div", { className: "player" });
  const status = make("p", { className: "player-status", hidden: true });
  status.setAttribute("role", "status");
  const say = text => {
    status.hidden = !text;
    status.replaceChildren(text + " ", make("a", { href: "https://www.youtube.com/watch?v=" + id,
      target: "_blank", rel: "noopener", textContent: "Open on YouTube" }));
  };
  const load = () => {
    if (!navigator.onLine) return say("You are offline. Check your connection, then tap play again.");
    say("");
    const src = new URL("https://www.youtube-nocookie.com/embed/" + id);
    src.search = new URLSearchParams({ autoplay: 1, playsinline: 1, rel: 0, enablejsapi: 1,
      cc_load_policy: 1, cc_lang_pref: "en", origin: location.origin,
      ...(document.fullscreenEnabled ? { fs: 0 } : {}) });
    const frame = make("iframe", { src: src.href, title: b.title, allow: "autoplay; encrypted-media; picture-in-picture; fullscreen",
      referrerPolicy: "strict-origin-when-cross-origin", allowFullscreen: true });
    box.replaceChildren(frame);
    let started = false, buffering;
    const slow = setTimeout(() => { if (!started && frame.isConnected) say("Video not starting?"); }, 12000);
    loadApi().then(YT => new YT.Player(frame, { events: {
      onStateChange: ({ data }) => {
        clearTimeout(buffering);
        if (data === 1) { started = true; clearTimeout(slow); say(""); status.hidden = true; }
        if (data === 3) buffering = setTimeout(() => say("Buffering. Your connection may be slow; try a lower quality in the player settings."), 4000);
        if (data === 0) say(live ? "The livestream has ended." : "This recording has ended.");
      },
      onError: () => { clearTimeout(slow); say(live ? "The livestream is unavailable here right now." : "This video is unavailable here."); }
    } })).catch(() => {});
  };
  const button = make("button", { textContent: "▶", ariaLabel: "Play " + b.title, onclick: load });
  button.style.backgroundImage = `url("${encodeURI(b.thumbnail || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`)}")`;
  box.append(button);
  wrap.append(box, status);
  return wrap;
}
