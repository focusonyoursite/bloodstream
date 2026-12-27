# BDLE_VC — Bloodstream Download Engine (`bdle`)

Actuele versie: <!-- @bdle:current-version -->0.1.11<!-- /@bdle:current-version -->

Dit bestand is de **enige bron van waarheid** voor het applicatieversienummer van Bloodstream Download Engine (`bdle`). Alle geregistreerde plekken in code, manifests, website, docs en GitHub-homepages staan in [`scripts/version-targets.json`](scripts/version-targets.json) en worden gesynchroniseerd met [`scripts/sync-version.mjs`](scripts/sync-version.mjs) (inclusief afgeleide GEO-bestanden via `site/scripts/sync-geo.mjs`).

> **Let op:** `package.lock` bevat externe `anomalyco/blood.git` stdlib-hashes (`0.1.0`) en `v0.0.22` is de versie van de Blood-compiler; beide worden bewust **niet** aangepast door `sync-version.mjs`.

## Commando's

```sh
node scripts/sync-version.mjs                 # Synchroniseer alle targets + site GEO-bestanden vanuit BDLE_VC.md
node scripts/sync-version.mjs --check         # Controleer op drift (exit 0 = schoon)
node scripts/sync-version.mjs --bump patch    # Verhoog patch-versie (of minor/major) + maak logkop + sync
node scripts/sync-version.mjs --set X.Y.Z     # Zet expliciete versie + sync
node scripts/sync-version.mjs --audit         # Detecteer achtergebleven hardcoded versies in git-tracked files
```

## Versiehistorie

### v0.1.11 (2026-12-27)
- **Wat:** De gelokaliseerde GitHub README-visuals in `docs/assets/` visueel verfijnd (`hero-stream-{en,nl,zh}-{dark,light}.webp` en `usp-weights-{en,nl,zh}-{dark,light}.svg`) en de JSON-LD-structuur op `site/index.html` uitgebreid van `"@type": "SoftwareApplication"` naar `["SoftwareApplication", "SoftwareSourceCode"]`.
- **Waarom:** De dubbele rode voortgangsbalken (onder de hero en boven de 3-gewichtenkaart) en knipperende rode kaartkaders gaven onrust; de gewichten oogden nog te glanzend/zwevend op het blad, het vectorbloed oogde te fel, en de legenda + wand-streepjes waren relieken uit een eerdere opzet. Daarnaast rapporteerde Schema.org Validator twee waarschuwingen op `programmingLanguage` en `codeRepository` bij uitsluitend `SoftwareApplication`.
- **Hoe:** Alle 9 gewicht-sprites mat en ruw verweerd zonder rim-highlights met donkere underside Contact-AO, gegrond op exact gemeten perspectivische Contact-AO + Cast Ground Shadow polygonen; de oude vector-bloedblob vervangen door donkere fotorealistische veneuze bloedpoelen met 2–3 ultradunne sijpelsporen; voortgangsbalken, rode kaders, schokgolven, ondergloed, legenda en kalibratie-streepjes verwijderd (`219–225 KiB` per SVG, ≤ `3.10 MiB` per WebP); en `"SoftwareSourceCode"` toegevoegd aan `@type` in `site/index.html`.

### v0.1.10 (2026-12-27)
- **Wat:** De GitHub-homepages (`README.md`, `README.nl.md`, `README.zh.md`) en `docs/assets/` uitgebreid naar volledig gelokaliseerde visuals voor Engels, Nederlands en Vereenvoudigd Chinees (`dark`, `light` en `prefers-reduced-motion`). Het overwoekerde forensische extractie-diorama (`hero-stream-{en,nl,zh}-{dark,light}.webp`, `960×540`, `13.1s` + statische fallbacks) vervangt de oude EN-only hero, en pure-code geanimeerde SVG-benchmarkbewijzen (`usp-weights-{en,nl,zh}-{dark,light}.svg`, `960×415`, met ingebouwde `prefers-reduced-motion`) vervangen de oude `usp-problem-solution-*.webp`-console. De 8 verouderde ongelokaliseerde bestanden zijn opgeruimd en `docs/README.md` + `docs/design-spec.md` zijn bijgewerkt.
- **Waarom:** Bezoekers van de Nederlandse en Chinese README zagen voorheen Engelse teksten in de visuals, het uitwerpen van de videokaart liep nog voor de uitwerpbuis langs, en er miste directe stapbegeleiding aan het begin van de animatie. Met pure-code SVG's voor de drie zware benchmarkgewichten (`9.8× / 497.4 MiB/s`, `1.5 ms / 144×`, `100% lokaal`) blijft het gewicht laag (~234–238 KiB) terwijl GitHub dark/light én `prefers-reduced-motion` direct ondersteunt en overal consistent het merk `BLOODSTREAM` wordt gevoerd.
- **Hoe:** Het diorama is opnieuw opgebouwd met rustige lead-in, perspectivische muurgraffiti, vochtige mossige overwoekering met subtiele beweging, gecorrigeerde uitwerpbuis-maskering en 4 sequentiële zwevende stap-callouts per taal (`libwebp_anim`/`libwebp`, ≤ 3.2 MiB per bestand). De USP-sectie is als zelfstandige pure-code SVG opgebouwd (geen `<script>`, geen `<foreignObject>`, geen externe URL's) met geanimeerde stoom, bloedsporen en drie sequentieel vallende gewichten van steen, eiken en gietijzer op dampende gebrandmerkte vleesblokken (`SLOW`/`BLOAT`/`LEAKS` per taal) boven de `1 BINARY (9.6 MiB) · 4 SURFACES`-strip.

### v0.1.9 (2026-12-27)
- **Wat:** De twee opvallende notices (`IMPORTANT` en `WARNING`) onder de hero in `README.md`, `README.nl.md` en `README.zh.md` verplaatst naar compacter `<sub>`-lettertype onderaan onder `Security & License`. Op de vrijgekomen plek direct onder de hero een geanimeerde `PROBLEM → SOLUTION` USP-console geplaatst (`docs/assets/usp-problem-solution-{dark,light}.webp`, `960×320`, `13.2s`) met statische `2×2` `prefers-reduced-motion`-fallbacks (`usp-problem-solution-static-{dark,light}.webp`, `960×360`). Daarnaast de versietag in `<p align="center">` gefixt van letterlijke backticks naar `<code>v0.1.9</code>`.
- **Waarom:** De juridische en pre-alpha TLS-waarschuwingen namen de eerste viewport direct onder de hero in beslag terwijl bezoekers daar eerst de kernwaarde willen zien. De nieuwe animatie zet de vier bewezen USP's (`144×` opstart, `9.8×` Range / `5.9×` HLS, `ZERO CLOUD`, `4 SURFACES`) direct onder het horror-diorama in dezelfde donkere lab-stijl; de meldingen blijven volledig behouden maar rustig onderaan.
- **Hoe:** Deterministische 4-cases HTML/SVG-console (`IBM Plex Mono`, exact `BS`-merk, ECG-lijn, micro-druppel op de klep) gerenderd via Playwright (`211` frames) en gecodeerd via `libwebp_anim`/`libwebp` (`891/866 KiB` animatie, `24–25 KiB` statische matrix); in alle drie de README's gekoppeld met GitHub-geverifieerde `<picture>` media-queries (`prefers-reduced-motion` + `prefers-color-scheme`) en HTML-veilige `<sub>`/`<code>`/`<a>`-tags.

### v0.1.8 (2026-12-27)
- **Wat:** De statische isometrische hero-SVG (`hero-stream-{dark,light}.svg`) in `README.md`, `README.nl.md`, `README.zh.md` en `docs/assets/` vervangen door een geanimeerd forensisch horror-extractiediorama als WebP (`hero-stream-{dark,light}.webp`, `11.3s`, `960×540`) met statische `prefers-reduced-motion`-fallbacks (`hero-stream-static-{dark,light}.webp`). Daarnaast het losse CAD-architectuurdiagram uit de drie top-level README's gehaald (blijft behouden in `docs/guide/*/architecture.md`) en `docs/README.md` + `docs/design-spec.md` bijgewerkt.
- **Waarom:** De vorige SVG-hero voelde te steriel en nietszeggend. De nieuwe 4-aktes animatie laat visueel zien wat `bdle` doet: zware web-bloat wordt uitgeperst tot karmozijnen vloeistof, met hoge druk door 8 parallelle buizen gejaagd en als schone solo-video uitgestoten — volledig in een strakke donkere lab-horrorstijl zonder visuele ruis.
- **Hoe:** Camera-locked isometrische keyframes gegenereerd en geanimeerd, gecomposited met 4-aktes `IBM Plex Mono` HUD-overlays en exact `BS`-merk, opgeschoond met een `#0d1117` void-mask (met behoud van stoomwolken) en geëxporteerd via `libwebp_anim`/`libwebp` (`2.74 MiB` animatie, `57–59 KiB` statische fallback). In alle drie de README's gekoppeld via GitHub-geverifieerde `<picture>` media-queries (`prefers-reduced-motion: reduce` + `prefers-color-scheme: dark`).

### v0.1.7 (2026-12-26)
- **Wat:** De oude platte GitHub-diagrammen vervangen door twee chirurgische isometrische `anatomy-asset` machines (`hero-stream` en `architecture`, dark & light), `bench-compare-*.svg` verwijderd, `site/api/stars.js` uitgebreid met een live SVG Star-badge (`?format=svg`), en de drie README's (`README*.md`) in `bdle.stream`-stijl vernieuwd (inclusief `Supported Media` en `138/138` tests).
- **Waarom:** De vorige SVG-animaties oogden te vlak en herhalend. De nieuwe isometrische machines geven een strakke, rustige bio-horror/lab-uitstraling met échte 4-toons schaduw, subtiele CSS-only beweging en volledige `prefers-reduced-motion`-stop; de live SVG-badge verlaagt de frictie om een GitHub Star te geven.
- **Hoe:** Gebouwd met `iso-kit.mjs`/`asset.mjs` (`xmllint`-schoon, 4× zoom & reduced-motion geverifieerd) op exacte GitHub-ondergronden (`#0d1117` / `#ffffff`); `site/api/stars.js` (CommonJS) rendert gecachete `image/svg+xml`-badges per `theme`, `variant` (`repo`/`profile`) en `lang` (`en`/`nl`/`zh`); `bench-compare` verwijderd uit `docs/assets/`, `docs/README.md`, `docs/design-spec.md` en `docs/guide/*/benchmarks.md`.

### v0.1.6 (2026-12-26)
- **Wat:** Automatische cache-busting (`?v=X.Y.Z`) voor alle lokale CSS/JS-assets op de homepage, docs en web app (plus bijpassende PWA service worker) en een visueel aangescherpte `#media`-sectie.
- **Waarom:** Vercel/browser-cache (`s-maxage=86400`, `stale-while-revalidate=604800`) leverde na `v0.1.5` tijdelijk nog oude `home.css` bij nieuwe HTML, waardoor `.bs-media-*` zonder opmaak als platte tekst toonde. Tegelijk kreeg de sectie sterkere visuele hiërarchie.
- **Hoe:** `?v=X.Y.Z` toegevoegd aan alle 19 CSS/JS-tags in `site/index.html`, `site/docs/index.html` en `site/app/index.html` en geregistreerd in `scripts/version-targets.json`; `site/app/sw.js` gebruikt nu geversioneerde `CORE_SHELL`-URL's zonder `?v=` te strippen; `#media` uitgebreid met 42×42 duotone SVG-tegels, monospace formaat-/categorie-chips, een `--plugin`-calloutbalk met CTA-knop, uniforme karmozijnen rand op plugin-kaarten en gestippeld amber op DRM.

### v0.1.5 (2026-12-26)
- **Wat:** Overzicht van direct ondersteunde open protocollen vs. niet-ingebouwde media (`--plugin` / DRM) toegevoegd op de homepage (`#media`), een compacte protocolstrip in de Web App (`/app/`), en één neutrale `--plugin`-handleiding in de Docs (`/docs/#plugins`).
- **Waarom:** Direct duidelijk maken wat out-of-the-box werkt, hoe niet-DRM-bronnen buiten open protocollen lokaal via `--plugin PATH` te activeren zijn en dat DRM altijd geweigerd wordt — zonder merkinbreuk (eigen protocol- en categorie-badges in plaats van platformlogo's) en zonder omzeilingshandleidingen per platform.
- **Hoe:** 6 eigen monochrome+karmozijnen SVG-protocolkaarten en 3 categoriekaarten (gesloten platforms, geauthenticeerde/eigen API's, DRM-geweigerd) met dieplinks naar `/docs/#plugins`, `#plugins-contract` en `#plugins-rules` in `site/index.html`, `site/home.css` en `site/i18n-home.js`; compacte `.wb-proto-bar` in `site/app/`; geverifieerde `MediaInfo`-JSON (getest met `./bloodstream -j --plugin`), veiligheidsregels en neutraal Python 3-voorbeeldscript in `site/docs/` (EN/NL/中文).

### v0.1.4 (2026-12-26)
- **Wat:** Zwevende live 8-baans voortgangsdock (`#live-transfer-card`) in de Web App (`/app/`) en directe WSL2/repo-root commando's (`./ext/install-native-host.sh`, `./bloodstream`) in extensie, Web App en `ext/README.md`.
- **Waarom:** Na het klikken op *Start demodownload* of *Download* viel de live voortgang onder de fold (`#queue-list`). Daarnaast faalde `ext\install-native-host.bat` in zowel WSL2-bash (`\`-escaping) als Windows PowerShell (mist `.\` en repo-root) en gaf losse `bloodstream` `command not found` vanuit de repomap.
- **Hoe:** `#live-transfer-card` als `position: fixed`-dock met live 8-baans bars, snelheid/percentage, sluitknop en `Wachtrij ↓`-sprongknop (incl. rij-highlight) toegevoegd aan `site/app/` (zonder layout-shift of overlap op desktop en mobiel); `buildNativeSetupCommand` in `ext/i18n.js` altijd naar `./ext/install-native-host.sh <id>` laten wijzen (werkt ook vanuit WSL2 naar Windows `HKCU`) met bijgewerkte EN/NL/ZH-instructies; `buildCliCommand` (`ext/i18n.js`), `buildCliParts` (`site/app/app.js`), daemon-popover (`site/app/index.html`) en `ext/README.md` aangepast naar `./bloodstream`; PWA-cache in `site/app/sw.js` verhoogd naar `v0.1.4`.

### v0.1.3 (2026-12-26)
- **Wat:** Togglebare, ultra-lichte pagina-bloedindicatie (`bleedCue`, standaard aan) op maximaal 3 zichtbare gedetecteerde media-elementen in het actieve tabblad.
- **Waarom:** Direct visueel laten zien dat er downloadbare media op een pagina staat zonder zware scripts, layout-shift of interferentie met videospelerknoppen (toolbar-iconen worden door Chrome/Firefox hard afgeknipt op het eigen icoonvak).
- **Hoe:** Gesloten Shadow DOM-host (`data-bdle-bleed-host`, `pointer-events: none`) in `ext/content.js` met pure CSS GPU-composited druppels (`transform`/`opacity`, `prefers-reduced-motion`, pauze in achtergrondtabs, teardown bij uitzetten of 0 targets); snelle druppel-toggle in de popup (`#bleed-toggle`) en Aan/Uit-rij in *Settings*, direct gesynchroniseerd via `storage.onChanged`.

### v0.1.2 (2026-12-26)
- **Wat:** Automatische vrije-poort-fallback (`7474`–`7489`) in de Blood-daemon, MV3 `nativeMessaging` auto-start bridge met parallelle poort-discovery in de extensie, en proportioneel schaalbare extensie-popup (`85%`–`145%`).
- **Waarom:** Voorkomen dat gebruikers `bloodstream serve` handmatig moeten starten of vastlopen op een bezette poort, en de popup op zowel compacte schermen als hoge-DPI monitors leesbaar en in verhouding houden.
- **Hoe:** `ServerConfig.auto_port` + `bind_listener_with_fallback` in `pkg/server/lib.blood`; zero-dependency `ext/native-host/bdle_host.py` + `ext/install-native-host.sh`/`.bat` (Windows 11/WSL2 HKCU, Linux, macOS); parallelle `/api/health`-scan en auto-start/retry in `ext/background.js`; `--popup-scale` + `rem`-layout, onderhoek-sleepgrepen, sneltoetsen (`Ctrl/Cmd` + `+`/`-`/`0`) en een schaal-slider in *Settings*.

### v0.1.1 (2026-12-26)
- **Wat:** Centrale versiesynchronisatie (`BDLE_VC.md`, voorheen `VERSIEBEHEER.md`, `scripts/version-targets.json`, `scripts/sync-version.mjs`) ingericht en alle applicatie-instanties verhoogd van `0.1.0` naar `0.1.1`.
- **Waarom:** Voorkomen dat versienummers bij releases of pushes handmatig over de hele repo gezocht moeten worden of verspreid raken (code, extensie-manifests, website, docs, JSON-LD, README's en service worker cache).
- **Hoe:** Alle hardcoded `0.1.0`-voorkomens omgezet naar `model.VERSION` (Blood), `BDLE_VERSION` / `window.BDLE_VERSION` / `data-bdle-version` (site JS/HTML), `<!-- @bdle:version -->` markers (Markdown), en geankerde JSON-sleutels/patronen in `scripts/version-targets.json`. `sync-version.mjs` draait automatisch `site/scripts/sync-geo.mjs` mee om `llms.txt`, `llms-full.txt`, `ai-context.md`, `ai-faq.json` en `site/AGENTS.md` gelijk te houden.

### v0.1.0 (2026-12-25)
- **Wat:** Initiële publieke release van Bloodstream Download Engine (`bdle`) in Blood `v0.0.22` (CLI, loopback daemon, static showcase `https://bdle.stream`, interactieve docs, PWA, MV3-extensie voor Chromium & Firefox).
- **Waarom:** Eerste volledige open-protocol downloadengine-showcase met geverifieerde Linux x86-64 loopback-benchmarks, strikte DRM-weigering, SEO-veilige AI-gateway en meertalige documentatie (EN, NL, 中文).
- **Hoe:** Pure Blood-workspace (`pkg/*`, `apps/bloodstream`), zero-dependency statische site (`site/`), afzonderlijke MV3-manifests voor Chromium (`ext/manifest.json`) en Firefox (`ext/manifest.firefox.json`).
