// "Install app" button. Loaded before app.js so the browser's install offer is not missed.
(() => {
  const button = document.getElementById("install"), help = document.getElementById("install-help");
  const installed = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  if (installed || new URLSearchParams(location.search).has("embed")) return;
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  let offer = null;
  button.hidden = false;
  addEventListener("beforeinstallprompt", e => { e.preventDefault(); offer = e; button.hidden = false; });
  addEventListener("appinstalled", () => { button.hidden = true; help.hidden = true; });
  button.onclick = async () => {
    if (offer) {
      offer.prompt();
      await offer.userChoice.catch(() => {});
      offer = null; // an offer can be used only once
      return;
    }
    help.textContent = /FBAN|FBAV|Instagram|WhatsApp|; wv\)/.test(ua)
      ? "Open this page in Chrome or Safari first, then tap Install app."
      : ios ? "On iPhone or iPad: tap the Share button, then \"Add to Home Screen\", then Add."
      : "Open your browser menu (\u22ee) and tap \"Install app\" or \"Add to Home screen\".";
    help.hidden = !help.hidden;
  };
})();
