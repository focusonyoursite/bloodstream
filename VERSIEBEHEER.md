# VERSIEBEHEER — Bloodstream Download Engine (`bdle`)

Actuele versie: <!-- @bdle:current-version -->0.1.1<!-- /@bdle:current-version -->

Dit bestand is de **enige bron van waarheid** voor het applicatieversienummer van Bloodstream Download Engine (`bdle`). Alle geregistreerde plekken in code, manifests, website, docs en GitHub-homepages staan in [`scripts/version-targets.json`](scripts/version-targets.json) en worden gesynchroniseerd met [`scripts/sync-version.mjs`](scripts/sync-version.mjs) (inclusief afgeleide GEO-bestanden via `site/scripts/sync-geo.mjs`).

> **Let op:** `package.lock` bevat externe `anomalyco/blood.git` stdlib-hashes (`0.1.0`) en `v0.0.22` is de versie van de Blood-compiler; beide worden bewust **niet** aangepast door `sync-version.mjs`.

## Commando's

```sh
node scripts/sync-version.mjs                 # Synchroniseer alle targets + site GEO-bestanden vanuit VERSIEBEHEER.md
node scripts/sync-version.mjs --check         # Controleer op drift (exit 0 = schoon)
node scripts/sync-version.mjs --bump patch    # Verhoog patch-versie (of minor/major) + maak logkop + sync
node scripts/sync-version.mjs --set X.Y.Z     # Zet expliciete versie + sync
node scripts/sync-version.mjs --audit         # Detecteer achtergebleven hardcoded versies in git-tracked files
```

## Versiehistorie

### v0.1.1 (2026-12-26)
- **Wat:** Centrale versiesynchronisatie (`VERSIEBEHEER.md`, `scripts/version-targets.json`, `scripts/sync-version.mjs`) ingericht en alle applicatie-instanties verhoogd van `0.1.0` naar `0.1.1`.
- **Waarom:** Voorkomen dat versienummers bij releases of pushes handmatig over de hele repo gezocht moeten worden of verspreid raken (code, extensie-manifests, website, docs, JSON-LD, README's en service worker cache).
- **Hoe:** Alle hardcoded `0.1.0`-voorkomens omgezet naar `model.VERSION` (Blood), `BDLE_VERSION` / `window.BDLE_VERSION` / `data-bdle-version` (site JS/HTML), `<!-- @bdle:version -->` markers (Markdown), en geankerde JSON-sleutels/patronen in `scripts/version-targets.json`. `sync-version.mjs` draait automatisch `site/scripts/sync-geo.mjs` mee om `llms.txt`, `llms-full.txt`, `ai-context.md`, `ai-faq.json` en `site/AGENTS.md` gelijk te houden.

### v0.1.0 (2026-12-25)
- **Wat:** Initiële publieke release van Bloodstream Download Engine (`bdle`) in Blood `v0.0.22` (CLI, loopback daemon, static showcase `https://bdle.stream`, interactieve docs, PWA, MV3-extensie voor Chromium & Firefox).
- **Waarom:** Eerste volledige open-protocol downloadengine-showcase met geverifieerde Linux x86-64 loopback-benchmarks, strikte DRM-weigering, SEO-veilige AI-gateway en meertalige documentatie (EN, NL, 中文).
- **Hoe:** Pure Blood-workspace (`pkg/*`, `apps/bloodstream`), zero-dependency statische site (`site/`), afzonderlijke MV3-manifests voor Chromium (`ext/manifest.json`) en Firefox (`ext/manifest.firefox.json`).
