#!/usr/bin/env node
/* Deterministic GEO / AI-context artifact generator for bdle.stream.
 * Single source of truth: site/data/content-blocks.json
 * Usage:
 *   node site/scripts/sync-geo.mjs         # write generated files
 *   node site/scripts/sync-geo.mjs --check # verify byte-for-byte freshness
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SITE_DIR = path.resolve(__dirname, "..");
const SOURCE_PATH = path.join(SITE_DIR, "data", "content-blocks.json");

const checkMode = process.argv.includes("--check");
const content = JSON.parse(fs.readFileSync(SOURCE_PATH, "utf8"));
const { meta, benchmarks, blocks, faqs, cliCommands, dslSummary, packages, otherDirectories, apiEndpoints, clients, securityInvariants, richSnippets } = content;

function ensureTrailingNewline(text) {
  return text.endsWith("\n") ? text : `${text}\n`;
}

function renderLlmsTxt() {
  const startupVer = benchmarks.find((b) => b.id === "startup-version");
  const startupHelp = benchmarks.find((b) => b.id === "startup-help");
  const range50 = benchmarks.find((b) => b.id === "range-50mib");
  const hls32 = benchmarks.find((b) => b.id === "hls-32seg");

  return ensureTrailingNewline([
    `# ${meta.name} (${meta.shortName})`,
    "",
    `> ${meta.tagline} Created by ${meta.author} (${meta.license} License). Independent of Anomaly and \`blood-lang.org\`. Canonical site: ${meta.canonicalUrl.replace(/\/$/, "")}`,
    "",
    "## Summary",
    "",
    `- **Repository:** ${meta.repoUrl}`,
    `- **Copyright:** ${meta.copyright}`,
    `- **License:** ${meta.license} (\`${meta.licenseUrl}\`)`,
    `- **Version:** \`${meta.version}\``,
    `- **Language:** ${meta.language} \`${meta.bloodVersion}\` (pure Blood workspace: ${meta.codebase.bloodLoc.toLocaleString("en-US")} LOC across ${meta.codebase.bloodFiles} \`.blood\` files, ${meta.codebase.binarySizeMiB} MiB native binary, ${meta.codebase.testsPassing}/${meta.codebase.testsTotal} tests passing)`,
    `- **Protocols:** HTTP Byte-Range with resume, HLS M3U8 with built-in FIPS-197 AES-128-CBC decryption, DASH MPD via \`pkg/xml\`, HTML5/OpenGraph/JSON-LD discovery, and optional local executable plugin hook (\`--plugin PATH\`, JSON stdout; rejects remote URLs and DRM)`,
    `- **Security & Legal:** Strict DRM refusal (even by exact format ID). The static website at \`${meta.canonicalUrl.replace(/\/$/, "")}\` performs zero server-side downloads, uploads, or external CDNs; local files dropped into the Splitscreen Lab are analyzed purely in-browser via File API and WebCrypto SHA-256. The local daemon (\`bloodstream serve\`) binds to \`127.0.0.1:7474\` by default with loopback-only CORS, flat \`output_template\` confinement, and SSRF protection against private/loopback target IPs.`,
    "",
    `## Measured Benchmarks (${meta.environment})`,
    "",
    `- **CLI cold startup (\`--version\`):** \`${startupVer.bloodstream}\` native binary vs \`216.0 ms\` ${startupVer.baselineName} (\`${startupVer.speedup}\` faster)`,
    `- **CLI cold startup (\`--help\`):** \`${startupHelp.bloodstream}\` vs \`216.7 ms\` ${startupHelp.baselineName} (\`${startupHelp.speedup}\` faster)`,
    `- **50 MiB local HTTP Range (8 connections):** \`101 ms\` (\`497.4 MiB/s\`) vs \`989 ms\` (\`50.6 MiB/s\`) ${range50.baselineName} (\`${range50.speedup}\` faster)`,
    `- **32-segment HLS, 16 MiB (\`-N 8\`):** \`228 ms\` (\`70.2 MiB/s\`) vs \`1334 ms\` (\`12.0 MiB/s\`) ${hls32.baselineName} (\`${hls32.speedup}\` faster)`,
    "",
    "## Documentation & Machine-Readable Endpoints",
    "",
    `- [Homepage & WebGL2 Splitscreen Lab](${meta.links.home}): Client-side 3D race comparing single-stream baseline against Bloodstream parallel lanes, transfer estimator, open-protocol pipeline explorer, and surface switcher (EN, NL, 中文).`,
    `- [Interactive Documentation](${meta.links.docs}): CLI command builder, Format Selector DSL sandbox, Output Template playground, architecture diagram, Server API reference, and benchmarks.`,
    `- [Web App / PWA](${meta.links.app}): Installable browser workbench operating in offline Demo Mode on public hosts and connecting on demand to local \`http://127.0.0.1:7474\`.`,
    `- [Full LLM Reference](${meta.links.llmsFull}): Self-contained technical reference covering CLI flags, DSL syntax, API endpoints, workspace packages, and build steps.`,
    `- [AI Context Pack](${meta.links.aiContext}): Grounded Markdown brief with direct answers, benchmark table, audience variants, and deep links.`,
    `- [Structured FAQ (JSON)](${meta.links.aiFaq}): ${faqs.length} verified Q&A entries in structured JSON.`,
    `- [Site Agent Guide](${meta.links.agents}): Compact instructions for automated coding and browsing agents.`,
    `- [AI Agent Gateway](${meta.links.forAgents}): Content-negotiated Markdown/JSON endpoint (\`?profile=chat|coding|faq\`, \`?format=markdown|json\`).`,
    `- [Security Policy](${meta.links.security}): Hardening guarantees, Blood \`${meta.bloodVersion}\` pre-alpha TLS note, and vulnerability reporting.`,
    `- [Third-Party Notices](${meta.links.notice}): Attribution for Blood stdlib packages and SIL OFL 1.1 typefaces.`
  ].join("\n"));
}

function renderLlmsFullTxt() {
  const pkgLines = packages.map((p) => `- \`${p.path}\`: ${p.purpose}`);
  const apiLines = apiEndpoints.map((ep) => {
    const reqPart = ep.requestBody ? ` -> body \`${ep.requestBody}\`` : "";
    return `- \`${ep.method} ${ep.path}\`${reqPart} -> ${ep.response}`;
  });
  const securityLines = securityInvariants.map((item) => `- ${item}`);
  const clientLines = clients.map((c) => `- **${c.name} (${c.url}):** ${c.description}`);
  const faqLines = faqs.flatMap((f) => [`### ${f.q}`, "", f.a, ""]);

  return ensureTrailingNewline([
    `# ${meta.name} (${meta.shortName}) - Full Technical Reference`,
    "",
    `Canonical URL: ${meta.canonicalUrl}`,
    `Repository: ${meta.repoUrl}`,
    `Copyright: ${meta.copyright} (${meta.license} License)`,
    `Toolchain: ${meta.language} ${meta.bloodVersion} (early pre-alpha), Clang ${meta.clangVersion} (16+ supported), lld`,
    `Version: ${meta.version}`,
    "",
    meta.independenceNotice,
    "",
    "## Security & Legal Posture",
    "",
    ...securityLines,
    "",
    "## Build & Quick Start",
    "",
    "```sh",
    ...cliCommands.build,
    "```",
    "",
    `Launchers: ${cliCommands.launchers.map((l) => `\`${l.split("#")[0].trim()}\``).join(" and ")}.`,
    "",
    "Common commands:",
    "",
    "```sh",
    ...cliCommands.examples,
    "```",
    "",
    `Config file: ${cliCommands.configPaths.map((p) => `\`${p}\``).join(" or ")}.`,
    "",
    "## Format Selector DSL (`-f`, `-S`)",
    "",
    ...dslSummary.formatSelector.map((line) => `- ${line}`),
    "",
    "## Output Templates (`-o`)",
    "",
    ...dslSummary.outputTemplates.map((line) => `- ${line}`),
    "",
    "## Workspace Packages",
    "",
    ...pkgLines,
    "",
    "Other workspace directories:",
    "",
    ...otherDirectories.map((d) => `- \`${d.path}\`: ${d.purpose}`),
    "",
    "## Local HTTP Server API (`http://127.0.0.1:7474`)",
    "",
    "CORS is restricted to loopback (`127.0.0.1`, `localhost`) and browser extension origins (`chrome-extension://`, `moz-extension://`); untrusted cross-origin mutating requests fail with `403 origin_forbidden`. Private/loopback target IPs are blocked with `400 private_host_blocked` unless `--allow-private-ips` is set.",
    "",
    ...apiLines,
    "",
    "## Clients",
    "",
    ...clientLines,
    "",
    "## Measured Benchmarks",
    "",
    `Environment: ${meta.environment}. Reproducible via \`python3 bench/run.py\`.`,
    "",
    richSnippets.benchmarkTableMarkdown,
    "",
    "## Frequently Asked Questions",
    "",
    ...faqLines
  ].join("\n").trimEnd());
}

function renderAiContextMd() {
  const blockLines = Object.values(blocks).flatMap((blk) => [
    `### ${blk.title} (\`${blk.id}\`)`,
    "",
    `- **default:** ${blk.variants.default}`,
    `- **agent:** ${blk.variants.agent}`,
    ""
  ]);

  return ensureTrailingNewline([
    `# ${meta.name} (${meta.shortName}) — AI Context Pack`,
    "",
    `> Schema: \`${content.schemaVersion}\` · Canonical: ${meta.canonicalUrl} · Version: \`${meta.version}\` · ${meta.copyright} (${meta.license})`,
    "",
    "## Direct Answer",
    "",
    richSnippets.directAnswer,
    "",
    "## Quick Links",
    "",
    ...richSnippets.deepLinks.map((l) => `- ${l.markdown}`),
    "",
    "## Verified Benchmarks",
    "",
    `Environment: ${meta.environment}.`,
    "",
    richSnippets.benchmarkTableMarkdown,
    "",
    "## Copyable CLI Quickstart",
    "",
    "```sh",
    richSnippets.cliQuickstart,
    "```",
    "",
    "## Copyable Local API Snippet",
    "",
    "```sh",
    richSnippets.localApiSnippet,
    "```",
    "",
    "## Canonical Content Blocks",
    "",
    ...blockLines,
    "## Security & Scope Guardrails",
    "",
    ...securityInvariants.map((item) => `- ${item}`),
    "",
    `Notice: ${meta.independenceNotice}`
  ].join("\n").trimEnd());
}

function renderAiFaqJson() {
  const payload = {
    schemaVersion: content.schemaVersion,
    canonicalUrl: meta.canonicalUrl,
    repoUrl: meta.repoUrl,
    name: `${meta.name} (${meta.shortName})`,
    version: meta.version,
    license: meta.license,
    copyright: meta.copyright,
    environment: meta.environment,
    faqs: faqs.map((f) => ({
      id: f.id,
      question: f.q,
      answer: f.a
    }))
  };
  return ensureTrailingNewline(JSON.stringify(payload, null, 2));
}

function renderSiteAgentsMd() {
  return ensureTrailingNewline([
    `# AGENTS.md — ${meta.canonicalUrl.replace(/^https?:\/\//, "").replace(/\/$/, "")} Static Showcase`,
    "",
    "Generated deterministically from `site/data/content-blocks.json` via `node site/scripts/sync-geo.mjs`.",
    "",
    "## Verified Facts",
    "",
    `- Project: **${meta.name} (${meta.shortName})** v\`${meta.version}\` — ${meta.copyright}, ${meta.license} License`,
    `- Toolchain: ${meta.language} \`${meta.bloodVersion}\`, Clang \`${meta.clangVersion}\` (${meta.codebase.bloodLoc.toLocaleString("en-US")} Blood LOC, ${meta.codebase.bloodFiles} \`.blood\` files, ${meta.codebase.binarySizeMiB} MiB native binary, ${meta.codebase.testsPassing}/${meta.codebase.testsTotal} tests passing)`,
    `- Independence: ${meta.independenceNotice}`,
    `- Static privacy: Zero server-side downloads, zero uploads, zero external CDNs. Splitscreen Lab analyzes local files via File API + WebCrypto SHA-256.`,
    "",
    "## Machine-Readable Endpoints",
    "",
    `- \`/llms.txt\` — concise summary (\`text/plain; charset=utf-8\`)`,
    `- \`/llms-full.txt\` — full technical reference (\`text/plain; charset=utf-8\`)`,
    `- \`/ai-context.md\` — structured AI context pack (\`text/markdown; charset=utf-8\`, \`noindex, nofollow\`)`,
    `- \`/ai-faq.json\` — structured JSON FAQ (\`application/json; charset=utf-8\`, \`noindex, nofollow\`)`,
    `- \`/AGENTS.md\` — this file (\`text/markdown; charset=utf-8\`, \`noindex, nofollow\`)`,
    `- \`/for-agents/\` or \`/api/agent\` — content-negotiated gateway (\`?profile=chat|coding|faq\`, \`?format=markdown|json\`)`,
    `- Content negotiation on \`/\` and \`/docs/\`: send \`Accept: text/markdown\` (or \`Accept: application/json\` on \`/\`).`,
    "",
    "## Measured Benchmarks",
    "",
    richSnippets.benchmarkTableMarkdown,
    "",
    "## Editing Rules",
    "",
    "- Edit `site/data/content-blocks.json`, never hand-edit generated GEO files (`llms.txt`, `llms-full.txt`, `ai-context.md`, `ai-faq.json`, `site/AGENTS.md`).",
    "- Regenerate with `node site/scripts/sync-geo.mjs` and verify with `node site/scripts/sync-geo.mjs --check`.",
    "- Keep `site/` zero-dependency (no npm packages) and keep `site/api/*.js` in CommonJS (Vercel Root Directory is `site/` with no `\"type\": \"module\"` `package.json`).",
    "- Never claim unsupported platform extractors or DRM circumvention, and never add external CDN dependencies."
  ].join("\n"));
}

const outputs = [
  { path: path.join(SITE_DIR, "llms.txt"), content: renderLlmsTxt() },
  { path: path.join(SITE_DIR, "llms-full.txt"), content: renderLlmsFullTxt() },
  { path: path.join(SITE_DIR, "ai-context.md"), content: renderAiContextMd() },
  { path: path.join(SITE_DIR, "ai-faq.json"), content: renderAiFaqJson() },
  { path: path.join(SITE_DIR, "AGENTS.md"), content: renderSiteAgentsMd() }
];

if (checkMode) {
  const stale = [];
  for (const out of outputs) {
    const rel = path.relative(path.resolve(SITE_DIR, ".."), out.path);
    if (!fs.existsSync(out.path)) {
      stale.push(`${rel} (missing)`);
      continue;
    }
    const existing = fs.readFileSync(out.path);
    const expected = Buffer.from(out.content, "utf8");
    if (!existing.equals(expected)) {
      stale.push(`${rel} (stale)`);
    }
  }
  if (stale.length > 0) {
    console.error("GEO artifacts out of sync:");
    for (const item of stale) console.error(`  - ${item}`);
    console.error("Run: node site/scripts/sync-geo.mjs");
    process.exit(1);
  }
  console.log(`sync-geo --check OK (${outputs.length} files up to date)`);
  process.exit(0);
}

for (const out of outputs) {
  fs.writeFileSync(out.path, out.content, "utf8");
  const rel = path.relative(path.resolve(SITE_DIR, ".."), out.path);
  console.log(`wrote ${rel} (${Buffer.byteLength(out.content, "utf8")} bytes)`);
}
