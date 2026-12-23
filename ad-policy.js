(function (root, factory) {
  const policy = factory();
  if (typeof module === "object" && module.exports) module.exports = policy;
  if (root) root.NourAdPolicy = policy;
})(typeof window !== "undefined" ? window : globalThis, function () {
  const MIN_SESSION_AGE_MS = 3 * 60 * 1000;
  const INTERSTITIAL_COOLDOWN_MS = 30 * 60 * 1000;
  const QUALIFIED_TRANSITIONS_PER_AD = 4;

  // Only non-reader navigational pages without imported religious text.
  const bannerPages = new Set(["articles.html", "journey.html"]);

  const interstitialSourcePages = new Set(["articles.html", "journey.html"]);

  function pageName(pathname) {
    const cleanPath = String(pathname || "").split(/[?#]/, 1)[0];
    const name = cleanPath.slice(cleanPath.lastIndexOf("/") + 1);
    return name || "index.html";
  }

  function isBannerAllowed(pathname) {
    return bannerPages.has(pageName(pathname)) && /^\/(?:articles|journey)\.html(?:[?#].*)?$/.test(String(pathname));
  }

  function isInterstitialSource(pathname) {
    return interstitialSourcePages.has(pageName(pathname)) && isBannerAllowed(pathname);
  }

  function isQualifiedGuideTransition(fromPathname, targetHref) {
    if (!isInterstitialSource(fromPathname)) return false;
    try {
      const base = typeof location !== "undefined" ? location.origin : "https://nour-quran.local";
      const targetUrl = new URL(targetHref, base + "/");
      return targetUrl.origin === base && /^\/guide-[a-z0-9-]+\.html$/i.test(targetUrl.pathname);
    } catch (_) {
      return false;
    }
  }

  function canShowInterstitial({
    now,
    sessionStartedAt,
    lastShownAt,
    qualifiedTransitionCount
  }) {
    const currentTime = Number(now) || Date.now();
    const sessionStart = Number(sessionStartedAt) || currentTime;
    const previousAd = Number(lastShownAt) || 0;
    const count = Number(qualifiedTransitionCount) || 0;

    return (
      currentTime - sessionStart >= MIN_SESSION_AGE_MS &&
      count > 0 &&
      count % QUALIFIED_TRANSITIONS_PER_AD === 0 &&
      currentTime - previousAd >= INTERSTITIAL_COOLDOWN_MS
    );
  }

  return {
    MIN_SESSION_AGE_MS,
    INTERSTITIAL_COOLDOWN_MS,
    QUALIFIED_TRANSITIONS_PER_AD,
    pageName,
    isBannerAllowed,
    isInterstitialSource,
    isQualifiedGuideTransition,
    canShowInterstitial
  };
});
