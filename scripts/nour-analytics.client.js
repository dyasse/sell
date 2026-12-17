(function () {
  "use strict";
  const id = "__NOUR_MEASUREMENT__";
  const panel = document.querySelector("[data-nour-analytics]");
  const host = location.hostname;
  if (!panel || !/^G-[A-Z0-9]{6,20}$/.test(id) ||
      !["nour-quran.com", "www.nour-quran.com"].includes(host) ||
      (window.Capacitor?.getPlatform?.() ?? "web") !== "web") return;

  const key = "nour.web.analytics-consent.v1";
  const disableKey = "ga-disable-" + id;
  const allow = panel.querySelector("[data-ga-allow]");
  const reject = panel.querySelector("[data-ga-reject]");
  const status = panel.querySelector("[data-ga-status]");
  if (!allow || !reject || !status) return;
  let initialized = false;
  let allowed = false;

  function readChoice() {
    try { return localStorage.getItem(key); } catch { return null; }
  }

  function start() {
    window[disableKey] = false;
    if (initialized || panel.dataset.nourAnalytics !== "editorial") return;
    initialized = true;
    const layerName = "nourAnalyticsLayer";
    window[layerName] = window[layerName] || [];
    function tag() { window[layerName].push(arguments); }
    // The optional tag is blocked before opt-in. Do not modify AdSense's consent state.
    tag("js", new Date());
    const pageLocation = location.origin + location.pathname;
    let referrer = "";
    try {
      const source = new URL(document.referrer);
      if (["https:", "http:"].includes(source.protocol) && source.origin !== location.origin) referrer = source.origin + "/";
    } catch { /* Keep an empty referrer. */ }
    tag("config", id, {
      send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false,
      page_location: pageLocation, page_referrer: referrer, cookie_prefix: "nour_ga4",
      cookie_expires: 60 * 60 * 24 * 90, cookie_update: false
    });
    tag("event", "page_view", { send_to: id, page_location: pageLocation, page_referrer: referrer });
    const script = document.createElement("script");
    script.async = true;
    script.referrerPolicy = "no-referrer";
    script.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(id) + "&l=" + layerName;
    script.dataset.nourGaLoader = "true";
    document.head.append(script);
  }

  function stop() {
    window[disableKey] = true;
    if (!allowed && !initialized && readChoice() !== "denied") return;
    try {
      for (const piece of document.cookie.split(";")) {
        const name = piece.trim().split("=")[0];
        if (!/^nour_ga4_[A-Za-z0-9_]+$/.test(name)) continue;
        document.cookie = name + "=; Max-Age=0; Path=/";
        document.cookie = name + "=; Max-Age=0; Path=/; Domain=nour-quran.com";
      }
    } catch { /* The tag is still disabled. */ }
  }

  function apply(choice) {
    if (choice === "granted") start(); else stop();
    allowed = choice === "granted";
    allow.disabled = allowed;
    reject.disabled = choice === "denied";
    status.textContent = allowed ? "قياس الزيارات مفعّل." :
      choice === "denied" ? "قياس الزيارات مرفوض." : "قياس الزيارات غير مفعّل.";
  }

  function save(choice) {
    try { localStorage.setItem(key, choice); } catch { /* Fail closed. */ }
    const stored = readChoice();
    apply(choice === "denied" ? "denied" : stored === "granted" ? "granted" : null);
    if (choice === "granted" && stored !== "granted") {
      status.textContent = "تعذّر حفظ اختيارك. قياس الزيارات غير مفعّل.";
    }
  }

  allow.addEventListener("click", () => save("granted"));
  reject.addEventListener("click", () => save("denied"));
  window.addEventListener("storage", (event) => {
    if (event.key === key || event.key === null) apply(readChoice());
  });
  apply(readChoice());
})();
