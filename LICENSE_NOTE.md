# License and Quran Source Attribution

This file documents the verified license and attribution for every Quran content source
used by Nour Quran. All content is streamed at runtime; no Quran audio or full text is
bundled, cached, or redistributed by this repository or its build artifacts.

---

## 1. Quran Text — Quran.com API

- **Provider:** Quran.com (https://quran.com)
- **Endpoint:** `https://api.quran.com/api/v4/`
- **Content used:** Chapters metadata, Uthmani script verses
- **License:** Free for non-commercial Islamic educational use under
  [Quran.com Terms of Service](https://quran.com/terms).
  The Quran text itself (Uthmani script) is classical religious scripture in the public domain.
- **Attribution required:** "Quran text provided by Quran.com"

---

## 2. Quran Audio — Reciter: Fahad Al-Kandari (فهد الكندري)

- **Primary CDN:** `https://download.quranicaudio.com/quran/fahad_alkandari/`
  Operated by QuranicAudio.com (https://quranicaudio.com)
- **Backup CDN:** `https://server11.mp3quran.net/fhd/`
  Operated by Mp3Quran.net (https://mp3quran.net)
- **Content used:** Streaming MP3 recitations (not downloaded/cached/redistributed)
- **License:** Freely available for personal and non-commercial Islamic use.
  QuranicAudio.com provides recitations for free streaming.
  All copyright in the recorded recitation belongs to Shaykh Fahad Al-Kandari.
- **Attribution required:**
  "Audio recitation by Shaykh Fahad Al-Kandari, courtesy of QuranicAudio.com"
- **In-app disclosure:** Visible in About page (`about.html`) and Privacy Policy (`privacy-policy.html`)

---

## 3. Tafsir and hadith — IslamHouse permission

Owner-provided written permission dated 22 December 2026 covers Nour Quran's website and Android app. It requires unchanged publisher text, visible attribution, free access, latest editions when updating, error reporting to admin@islamhouse.com, and decent ads never adjacent to their texts or audio. No fee or contract was requested. This permission does not extend to unrelated providers.

- Tafsir: **التفسير الميسر**, King Fahd Glorious Quran Printing Complex, source QuranEnc.com, key `arabic_moyassar`. The official publisher page was checked on 23 December 2026 and lists V1.0.1 (last update 9 November 2026). The live verse endpoint returns the tafsir and footnotes but not a version, and the Arabic translations-list API returns an empty list. The interface explicitly labels this as the last verified published edition, not the edition guaranteed for each API response. Fetch each verse directly with no local cache; display text and footnotes unmodified; offer the source link on failure. Recheck the official edition page and update the label at every release. Before production sign-off, obtain confirmation from the publisher that the verse endpoint serves that published edition (or adopt an official versioned dataset).
- Official [API documentation](https://quranenc.com/en/home/api/terms) and [edition page](https://quranenc.com/ar/browse/arabic_moyassar).
- Hadith: the five editorial articles retain links to the individual HadeethEnc.com records. The previously shortened quotations are withheld from the rendered verification block pending comparison with complete publisher records. Summaries are Nour editorial material, not a verbatim HadeethEnc reproduction.
- IslamHouse books/audio: no new import is included here. For future imports preserve the full item unchanged, identify IslamHouse.com and link the original item, verify the latest version and keep access free.
- Do not add AdSense to hadith pages or reading/tafsir pages. Native banner allowlist is limited to the two navigation pages. Check actual ad categories and Auto Ads exclusions in the publisher dashboard, and native placement on a device before release.
- Keep permission correspondence privately and report verified source errors to the contact above. Do not publish correspondence or claim broader licensing or endorsement.

The Quran.com and recitation rights documented above are separate and must still be verified for any monetized usage.
