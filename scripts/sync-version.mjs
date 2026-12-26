#!/usr/bin/env node
/* Single-source version synchronizer & auditor for Bloodstream Download Engine (bdle).
 * Canonical version lives in VERSIEBEHEER.md inside <!-- @bdle:current-version -->...<!-- /@bdle:current-version -->.
 * Registered targets live in scripts/version-targets.json.
 *
 * Usage:
 *   node scripts/sync-version.mjs                 # sync all registered targets + derived generators
 *   node scripts/sync-version.mjs --check         # verify parity (exit 0 = clean, 1 = drift)
 *   node scripts/sync-version.mjs --bump patch    # bump patch|minor|major in VERSIEBEHEER.md + sync
 *   node scripts/sync-version.mjs --set X.Y.Z     # set explicit semver in VERSIEBEHEER.md + sync
 *   node scripts/sync-version.mjs --audit         # scan git-tracked files for unregistered version strings
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");
const REGISTRY_PATH = path.join(__dirname, "version-targets.json");
const CURRENT_MARKER_RE = /(<!-- @bdle:current-version -->)(\d+\.\d+\.\d+)(<!-- \/@bdle:current-version -->)/;
const INLINE_MARKER_RE = /(<!-- @bdle:version -->`?v?)(\d+\.\d+\.\d+)(`?<!-- \/@bdle:version -->)/g;
const HTML_ATTR_RE = /(<span\b[^>]*\bdata-bdle-version\b[^>]*>)(\d+\.\d+\.\d+)(<\/span>)/g;
const SEMVER_RE = /^\d+\.\d+\.\d+$/;

function fail(msg) {
  console.error(`ERROR: ${msg}`);
  process.exit(1);
}

function readRegistry() {
  return JSON.parse(fs.readFileSync(REGISTRY_PATH, "utf8"));
}

function readCurrentVersion(sourcePath) {
  const raw = fs.readFileSync(sourcePath, "utf8");
  const match = raw.match(CURRENT_MARKER_RE);
  if (!match) {
    fail(`Missing <!-- @bdle:current-version -->X.Y.Z<!-- /@bdle:current-version --> marker in ${sourcePath}`);
  }
  return { raw, version: match[2] };
}

function bumpSemver(version, kind) {
  const parts = version.split(".").map((n) => Number.parseInt(n, 10));
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    fail(`Invalid semver in VERSIEBEHEER.md: ${version}`);
  }
  let [maj, min, pat] = parts;
  if (kind === "major") {
    maj += 1;
    min = 0;
    pat = 0;
  } else if (kind === "minor") {
    min += 1;
    pat = 0;
  } else if (kind === "patch") {
    pat += 1;
  } else {
    fail(`Invalid bump kind "${kind}" (use patch, minor, or major)`);
  }
  return `${maj}.${min}.${pat}`;
}

function updateSourceFile(sourcePath, nextVersion) {
  const { raw, version } = readCurrentVersion(sourcePath);
  if (version === nextVersion) {
    console.log(`VERSIEBEHEER.md already at ${nextVersion}`);
    return;
  }
  let updated = raw.replace(CURRENT_MARKER_RE, `$1${nextVersion}$3`);
  const heading = `### v${nextVersion} (`;
  if (!updated.includes(heading)) {
    const today = new Date().toISOString().slice(0, 10);
    const entry = [
      `### v${nextVersion} (${today})`,
      "- **Wat:** <beschrijf wijzigingen>",
      "- **Waarom:** <beschrijf reden>",
      "- **Hoe:** <beschrijf aanpak>",
      "",
    ].join("\n");
    const historyAnchor = "## Versiehistorie\n\n";
    if (updated.includes(historyAnchor)) {
      updated = updated.replace(historyAnchor, `${historyAnchor}${entry}\n`);
    } else {
      updated = `${updated.trimEnd()}\n\n${entry}\n`;
    }
  }
  fs.writeFileSync(sourcePath, updated, "utf8");
  console.log(`Updated VERSIEBEHEER.md: ${version} -> ${nextVersion}`);
}

function applyJsonKey(raw, keyPath, targetVersion, fileLabel, checkOnly) {
  const obj = JSON.parse(raw);
  let cursor = obj;
  for (let i = 0; i < keyPath.length - 1; i += 1) {
    if (!cursor || typeof cursor !== "object" || !(keyPath[i] in cursor)) {
      fail(`Missing JSON key path "${keyPath.join(".")}" in ${fileLabel}`);
    }
    cursor = cursor[keyPath[i]];
  }
  const leaf = keyPath[keyPath.length - 1];
  if (!cursor || typeof cursor !== "object" || !(leaf in cursor)) {
    fail(`Missing JSON leaf "${keyPath.join(".")}" in ${fileLabel}`);
  }
  const prev = String(cursor[leaf]);
  if (prev === targetVersion) {
    return { next: raw, changed: false, stale: false };
  }
  if (checkOnly) {
    return { next: raw, changed: false, stale: true, detail: `${keyPath.join(".")}=${prev} (expected ${targetVersion})` };
  }
  const escapedLeaf = leaf.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const leafRe = new RegExp(`("${escapedLeaf}"\\s*:\\s*")${prev.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(")`);
  const matchCount = (raw.match(new RegExp(leafRe.source, "g")) || []).length;
  if (matchCount !== 1) {
    fail(`Expected 1 JSON key match for "${keyPath.join(".")}" in ${fileLabel}, found ${matchCount}`);
  }
  const next = raw.replace(leafRe, `$1${targetVersion}$2`);
  return { next, changed: true, stale: false, detail: `${keyPath.join(".")}: ${prev} -> ${targetVersion}` };
}

function applyRegexRule(raw, regex, expectedMatches, targetVersion, fileLabel, label, checkOnly) {
  const globalRe = new RegExp(regex.source, regex.flags.includes("g") ? regex.flags : `${regex.flags}g`);
  const matches = [...raw.matchAll(globalRe)];
  if (matches.length !== expectedMatches) {
    fail(`Expected ${expectedMatches} ${label} match(es) in ${fileLabel}, found ${matches.length}`);
  }
  const staleValues = [];
  for (const m of matches) {
    if (m[2] !== targetVersion) staleValues.push(m[2]);
  }
  if (staleValues.length === 0) {
    return { next: raw, changed: false, stale: false };
  }
  if (checkOnly) {
    return {
      next: raw,
      changed: false,
      stale: true,
      detail: `${label}: found [${staleValues.join(", ")}] (expected ${targetVersion})`,
    };
  }
  const next = raw.replace(globalRe, `$1${targetVersion}$3`);
  return {
    next,
    changed: next !== raw,
    stale: false,
    detail: `${label}: [${staleValues.join(", ")}] -> ${targetVersion}`,
  };
}

function runSyncOrCheck(registry, targetVersion, checkOnly) {
  const staleItems = [];
  const updatedFiles = [];
  const fileBuffers = new Map();

  const loadFile = (relPath) => {
    if (!fileBuffers.has(relPath)) {
      const abs = path.join(ROOT, relPath);
      if (!fs.existsSync(abs)) fail(`Registered target file missing: ${relPath}`);
      fileBuffers.set(relPath, { abs, original: fs.readFileSync(abs, "utf8"), current: fs.readFileSync(abs, "utf8") });
    }
    return fileBuffers.get(relPath);
  };

  for (const target of registry.targets) {
    const buf = loadFile(target.file);
    let res;
    if (target.type === "json-key") {
      res = applyJsonKey(buf.current, target.path, targetVersion, target.file, checkOnly);
    } else if (target.type === "marker") {
      res = applyRegexRule(buf.current, INLINE_MARKER_RE, target.expectedMatches, targetVersion, target.file, "marker", checkOnly);
    } else if (target.type === "html-attr") {
      res = applyRegexRule(buf.current, HTML_ATTR_RE, target.expectedMatches, targetVersion, target.file, "data-bdle-version", checkOnly);
    } else if (target.type === "line-tag" || target.type === "anchored-regex") {
      const re = new RegExp(target.pattern, "g");
      res = applyRegexRule(buf.current, re, target.expectedMatches, targetVersion, target.file, target.type, checkOnly);
    } else {
      fail(`Unknown target type "${target.type}" in ${target.file}`);
    }
    if (res.stale) {
      staleItems.push(`${target.file} (${res.detail})`);
    } else if (res.changed) {
      buf.current = res.next;
      updatedFiles.push(`${target.file} (${res.detail})`);
    }
  }

  if (!checkOnly) {
    for (const [, buf] of fileBuffers) {
      if (buf.current !== buf.original) {
        fs.writeFileSync(buf.abs, buf.current, "utf8");
      }
    }
  }

  for (const gen of registry.derivedGenerators || []) {
    const args = [path.join(ROOT, gen.script)];
    if (checkOnly) args.push("--check");
    try {
      const out = execFileSync(process.execPath, args, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
      if (out.trim()) console.log(out.trim());
    } catch (err) {
      if (checkOnly) {
        const msg = ((err.stdout || "") + (err.stderr || "")).trim() || err.message;
        staleItems.push(`${gen.script} --check failed: ${msg}`);
      } else {
        fail(`${gen.script} failed: ${err.stderr || err.message}`);
      }
    }
  }

  if (checkOnly) {
    if (staleItems.length > 0) {
      console.error(`sync-version --check FAILED (target ${targetVersion}):`);
      for (const item of staleItems) console.error(`  - ${item}`);
      process.exit(1);
    }
    console.log(`sync-version --check OK (version ${targetVersion}, ${registry.targets.length} rules across ${fileBuffers.size} files)`);
    return;
  }

  console.log(`sync-version OK (version ${targetVersion}, ${updatedFiles.length} rule update(s) applied)`);
  for (const item of updatedFiles) console.log(`  updated ${item}`);
}

function runAudit(registry, currentVersion) {
  const excluded = new Set(registry.excludedFiles || []);
  const registeredFiles = new Set(registry.targets.map((t) => t.file));
  for (const gen of registry.derivedGenerators || []) {
    for (const out of gen.outputs || []) excluded.add(out);
  }
  const tracked = execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8" })
    .split(/\r?\n/)
    .filter(Boolean);

  const checkVersions = [...new Set([currentVersion, "0.1.0"])];
  const stray = [];

  for (const relPath of tracked) {
    if (excluded.has(relPath)) continue;
    const abs = path.join(ROOT, relPath);
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) continue;
    const raw = fs.readFileSync(abs);
    if (raw.includes(0)) continue; // skip binary files
    const lines = raw.toString("utf8").split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      for (const ver of checkVersions) {
        if (!line.includes(ver)) continue;
        if (ver === currentVersion && registeredFiles.has(relPath)) continue;
        // Ignore legitimate blood compiler version lines like v0.0.22 (handled implicitly since ver != 0.0.22)
        stray.push(`${relPath}:${i + 1}: [${ver}] ${line.trim().slice(0, 120)}`);
      }
    }
  }

  if (stray.length > 0) {
    console.error(`sync-version --audit found ${stray.length} unregistered version string(s):`);
    for (const hit of stray) console.error(`  - ${hit}`);
    process.exit(1);
  }
  console.log(`sync-version --audit OK (0 unregistered matches for ${checkVersions.join(", ")})`);
}

function main() {
  const args = process.argv.slice(2);
  const registry = readRegistry();
  const sourcePath = path.join(ROOT, registry.sourceFile);

  const bumpIdx = args.indexOf("--bump");
  const setIdx = args.indexOf("--set");
  const checkOnly = args.includes("--check");
  const auditMode = args.includes("--audit");

  if (bumpIdx !== -1 && setIdx !== -1) {
    fail("Cannot combine --bump and --set");
  }

  if (bumpIdx !== -1) {
    const kind = args[bumpIdx + 1];
    if (!kind) fail("Missing bump kind after --bump (patch|minor|major)");
    const { version } = readCurrentVersion(sourcePath);
    updateSourceFile(sourcePath, bumpSemver(version, kind));
  } else if (setIdx !== -1) {
    const next = args[setIdx + 1];
    if (!next || !SEMVER_RE.test(next)) fail(`Invalid semver after --set: "${next || ""}"`);
    updateSourceFile(sourcePath, next);
  }

  const { version: currentVersion } = readCurrentVersion(sourcePath);

  if (auditMode) {
    runAudit(registry, currentVersion);
    return;
  }

  runSyncOrCheck(registry, currentVersion, checkOnly);
}

main();
