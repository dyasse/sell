(() => {
  "use strict";

  // MP3Quran v4 coverage for Hafs r1 (audio paths from its public v3 catalog).
  // The Kandari album is partial; an unlisted MP3 path is not proof of coverage.
  const kandariSurahs = new Set([
    1, 2, 6, 12, 14, 17, 18, 19, 22, 23, 30, 31, 36, 42, 51, 52, 53, 54, 55,
    56, 57, 58, 59, 60, 61, 62, 63, 64, 66, 67, 68, 69, 70, 71, 72, 73, 74,
    75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92,
    93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107,
    108, 109, 110, 111, 112, 113, 114
  ]);
  const kandari = Object.freeze({ id: "fahad-kandari", name: "فهد الكندري" });
  const alafasy = Object.freeze({ id: "mishary-alafasy", name: "مشاري العفاسي" });

  function candidates(surahId) {
    const id = Number(surahId);
    if (!Number.isInteger(id) || id < 1 || id > 114) return [];
    const file = String(id).padStart(3, "0") + ".mp3";
    return (kandariSurahs.has(id) ? [kandari, alafasy] : [alafasy]).map((reciter) => ({
      ...reciter,
      url: "https://cdn.mp3quran.net/audio/" + reciter.id + "/r1/" + file
    }));
  }

  function bind(player, formatTime, { doc = document, nav = navigator, storage = localStorage } = {}) {
    if (!player) return null;
    const { wrapper, audio } = player;
    const byId = (id) => doc.getElementById(id);
    const title = byId("audioTrackTitle");
    const time = byId("audioTimeLabel");
    const button = byId("audioPlayPauseBtn");
    const seek = byId("audioSeek");
    const volume = byId("audioVolume");
    const status = doc.createElement("span");
    status.className = "audio-time-label";
    status.setAttribute("role", "status");
    title.parentElement.appendChild(status);
    const volumeKey = "nour_web_recitation_volume";
    let selected = null;
    let current = null;
    let pending = false;
    let controller = null;
    let failed = false;
    let audioUrl = "";

    const positionKey = () => "nour_web_recitation_pos::" + selected.surahId + "::" + current.id;
    function saveTime() {
      if (!selected || !current || pending || !Number.isFinite(audio.currentTime)) return;
      try { storage.setItem(positionKey(), String(audio.currentTime)); } catch {}
    }
    function savedTime() {
      try { return Math.max(0, Number(storage.getItem(positionKey())) || 0); } catch { return 0; }
    }
    try {
      const storedVolume = storage.getItem(volumeKey);
      if (storedVolume !== null && Number.isFinite(Number(storedVolume))) {
        audio.volume = Math.max(0, Math.min(1, Number(storedVolume)));
      }
    } catch {}
    volume.value = String(audio.volume);

    const media = nav.mediaSession;
    function render() {
      const visible = Boolean(selected);
      wrapper.hidden = !visible;
      doc.body.classList.toggle("has-audio-player", visible);
      const playing = Boolean(current && !pending && !audio.paused);
      button.disabled = pending || !selected;
      button.setAttribute("aria-label", playing ? "إيقاف مؤقت" : "تشغيل");
      const icon = button.querySelector("i");
      if (icon) icon.className = playing ? "fa-solid fa-pause" : "fa-solid fa-play";
      title.textContent = !selected ? "تلاوة مختارة" : current
        ? selected.surahName + " • " + current.name : selected.surahName;
      const duration = current && Number.isFinite(audio.duration) ? audio.duration : 0;
      const played = current && Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
      time.textContent = formatTime(played) + " / " + formatTime(duration);
      seek.disabled = !current || !duration;
      seek.max = String(duration || 1);
      seek.value = String(Math.min(duration, played));
      if (media) {
        try { media.playbackState = playing ? "playing" : current ? "paused" : "none"; } catch {}
      }
    }
    function updateMedia() {
      if (!media || typeof MediaMetadata !== "function") return;
      try {
        media.metadata = current && selected
          ? new MediaMetadata({ title: selected.surahName, artist: current.name, album: "Nour Quran" })
          : null;
      } catch {}
    }

    // Bind rejection/cancellation before invoking play() to avoid missing an early error.
    function begin(url, signal) {
      return new Promise((resolve, reject) => {
        if (signal.aborted) return reject(new DOMException("Aborted", "AbortError"));
        let timer;
        let done = false;
        const end = (error) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          signal.removeEventListener("abort", abort);
          audio.removeEventListener("error", onError);
          if (error) reject(error);
          else resolve();
        };
        const abort = () => end(new DOMException("Aborted", "AbortError"));
        const onError = () => end(new Error("media-error"));
        signal.addEventListener("abort", abort, { once: true });
        audio.addEventListener("error", onError, { once: true });
        timer = setTimeout(() => end(new Error("media-start-timeout")), 7000);
        try {
          audio.src = url;
          Promise.resolve(audio.play()).then(() => end(), end);
        } catch (error) {
          end(error);
        }
      });
    }

    async function setTrack({ surahId, surahName }) {
      const options = candidates(surahId);
      if (!options.length) return false;
      const id = Number(surahId);
      if (selected?.surahId === id && current && !pending && !failed) {
        try {
          if (audio.paused) await audio.play();
          else { saveTime(); audio.pause(); }
          render();
          return true;
        } catch {
          failed = true;
        }
      }
      saveTime();
      controller?.abort();
      const request = new AbortController();
      controller = request;
      selected = { surahId: id, surahName: String(surahName || "سورة " + id) };
      pending = true;
      current = null;
      audioUrl = "";
      failed = false;
      status.textContent = "جاري تحميل التلاوة…";
      updateMedia();
      audio.pause();
      render();
      for (const source of options) {
        try {
          await begin(source.url, request.signal);
          if (request.signal.aborted || request !== controller) return false;
          current = source;
          audioUrl = source.url;
          const resume = savedTime();
          if (resume > 0 && Number.isFinite(audio.duration) && resume < audio.duration - 1) {
            try { audio.currentTime = resume; } catch {}
          }
          pending = false;
          status.textContent = "";
          updateMedia();
          render();
          return true;
        } catch (error) {
          if (request.signal.aborted || request !== controller) return false;
          audio.pause();
          if (error?.name === "NotAllowedError") break;
        }
      }
      audio.removeAttribute("src");
      audio.load();
      pending = false;
      failed = true;
      status.textContent = "تعذّر تشغيل التلاوة. اضغط تشغيل لإعادة المحاولة.";
      render();
      return false;
    }

    const getState = () => ({
      trackId: selected?.surahId ?? null,
      audioUrl, audioTitle: title.textContent,
      reciterId: current?.id ?? null,
      reciterName: current?.name ?? null,
      isPlaying: Boolean(current && !audio.paused)
    });

    audio.addEventListener("timeupdate", render);
    audio.addEventListener("loadedmetadata", render);
    ["play", "pause"].forEach((type) => audio.addEventListener(type, () => { if (!pending) render(); }));
    audio.addEventListener("ended", () => {
      if (current) { try { storage.removeItem(positionKey()); } catch {} }
      render();
    });
    audio.addEventListener("error", () => {
      if (!pending && current) {
        failed = true;
        status.textContent = "توقفت التلاوة. اضغط تشغيل لإعادة المحاولة.";
        render();
      }
    });
    button.addEventListener("click", () => { if (selected && !pending) setTrack(selected); });
    seek.addEventListener("input", () => {
      if (!current || !Number.isFinite(audio.duration)) return;
      audio.currentTime = Math.max(0, Math.min(audio.duration, Number(seek.value) || 0));
      saveTime();
      render();
    });
    volume.addEventListener("input", () => {
      audio.volume = Math.max(0, Math.min(1, Number(volume.value) || 0));
      try { storage.setItem(volumeKey, String(audio.volume)); } catch {}
    });
    window.addEventListener("pagehide", saveTime);
    if (media?.setActionHandler) {
      try {
        media.setActionHandler("play", () => {
          if (selected && (failed || !current)) setTrack(selected);
          else if (current && audio.paused) audio.play().catch(() => {});
        });
        media.setActionHandler("pause", () => { saveTime(); audio.pause(); });
      } catch {}
    }
    render();
    return { setTrack, getState };
  }

  window.NourWebRecitation = { candidates, bind };
})();
