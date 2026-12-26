/* SEO-safe AI-agent gateway for bdle.stream.
 * CommonJS required: Vercel Root Directory is site/ with no "type": "module" package.json.
 * Serves Markdown or JSON tailored by ?profile=chat|coding|faq or User-Agent.
 */
"use strict";

const content = require("../data/content-blocks.json");

const CACHE_CONTROL = "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400";
const CODING_UA_RE = /claudebot|claude-searchbot|cursor|anthropic|curl|httpie|python|node/i;
const CHAT_UA_RE = /oai-searchbot|chatgpt-user|perplexitybot|google-extended|gemini|applebot/i;
const VALID_PROFILES = new Set(["chat", "coding", "faq"]);

function getHeader(req, name) {
  const headers = req && req.headers ? req.headers : {};
  const target = name.toLowerCase();
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === target) {
      const value = headers[key];
      return Array.isArray(value) ? value.join(", ") : String(value || "");
    }
  }
  return "";
}

function parseUrl(req) {
  const raw = req && req.url ? String(req.url) : "/";
  try {
    return new URL(raw, content.meta.canonicalUrl);
  } catch (_) {
    return new URL("/", content.meta.canonicalUrl);
  }
}

function resolveProfile(url, userAgent) {
  const fromQuery = (url.searchParams.get("profile") || "").trim().toLowerCase();
  if (VALID_PROFILES.has(fromQuery)) {
    return fromQuery;
  }
  if (CODING_UA_RE.test(userAgent)) {
    return "coding";
  }
  if (CHAT_UA_RE.test(userAgent)) {
    return "chat";
  }
  return "chat";
}

function resolveFormat(url, acceptHeader) {
  const fromQuery = (url.searchParams.get("format") || "").trim().toLowerCase();
  if (fromQuery === "json") return "json";
  if (fromQuery === "markdown" || fromQuery === "md") return "markdown";

  const accept = (acceptHeader || "").toLowerCase();
  if (accept.includes("text/markdown")) return "markdown";
  if (accept.includes("application/json")) return "json";
  return "markdown";
}

function setAgentHeaders(res, profile, contentType) {
  res.setHeader("Content-Type", contentType);
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  res.setHeader("Vary", "Accept, User-Agent");
  res.setHeader("X-Bdle-Agent-Profile", profile);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", CACHE_CONTROL);
}

function buildChatMarkdown(route) {
  const { meta, faqs, richSnippets } = content;
  const keyFaqs = faqs.slice(0, 5);
  const lines = [
    `# ${meta.name} (${meta.shortName})`,
    "",
    richSnippets.directAnswer,
    "",
    ...(route === "docs" ? [`Active route: ${meta.links.docs} (Interactive Docs)`, ""] : []),
    "## Verified Benchmarks",
    "",
    richSnippets.benchmarkTableMarkdown,
    "",
    `_${meta.environment}._`,
    "",
    "## Quick CLI",
    "",
    "```sh",
    richSnippets.cliQuickstart,
    "```",
    "",
    "## Key FAQ",
    "",
    ...keyFaqs.flatMap((f) => [`**${f.q}**`, f.a, ""]),
    "## Direct Links",
    "",
    ...richSnippets.deepLinks.map((l) => `- ${l.markdown}`),
    "",
    `_${meta.copyright} · ${meta.license} License · ${meta.independenceNotice}_`
  ];
  return `${lines.join("\n")}\n`;
}

function buildCodingMarkdown(route) {
  const { meta, cliCommands, dslSummary, packages, apiEndpoints, securityInvariants, benchmarks, clients, richSnippets } = content;
  const lines = [
    `# ${meta.shortName} v${meta.version} — Coding Agent Spec`,
    `repo: ${meta.repoUrl} | site: ${meta.canonicalUrl} | route: ${route}`,
    `toolchain: ${meta.language} ${meta.bloodVersion}, Clang ${meta.clangVersion}, Python ${meta.pythonVersion}`,
    `codebase: ${meta.codebase.bloodLoc} Blood LOC, ${meta.codebase.bloodFiles} .blood files, ${meta.codebase.binarySizeMiB} MiB binary, ${meta.codebase.testsPassing}/${meta.codebase.testsTotal} tests`,
    `license: ${meta.license} (${meta.copyright}) | independent of Anomaly and blood-lang.org`,
    "",
    "## Build & Test",
    "```sh",
    ...cliCommands.build,
    "```",
    "",
    "## CLI",
    "```sh",
    ...cliCommands.examples,
    "```",
    `config: ${cliCommands.configPaths.join(" | ")}`,
    "",
    "## Format Selector DSL (-f, -S)",
    ...dslSummary.formatSelector.map((item) => `- ${item}`),
    "",
    "## Output Templates (-o)",
    ...dslSummary.outputTemplates.map((item) => `- ${item}`),
    "",
    "## Loopback HTTP API (http://127.0.0.1:7474)",
    ...apiEndpoints.map((ep) => {
      const req = ep.requestBody ? ` req=${ep.requestBody}` : "";
      return `- \`${ep.method} ${ep.path}\`${req} res=${ep.response} (${ep.notes})`;
    }),
    "",
    "## Packages",
    ...packages.map((p) => `- \`${p.path}\`: ${p.purpose}`),
    "",
    "## Clients",
    ...clients.map((c) => `- ${c.name} (${c.url}): ${c.description}`),
    "",
    "## Security Invariants",
    ...securityInvariants.map((item) => `- ${item}`),
    "",
    "## Benchmarks",
    richSnippets.benchmarkTableMarkdown,
    "",
    `sources: ${benchmarks.length} verified entries | ${meta.links.llmsFull} | ${meta.links.aiContext}`
  ];
  return `${lines.join("\n")}\n`;
}

function buildFaqMarkdown() {
  const { meta, faqs, richSnippets } = content;
  const lines = [
    `# ${meta.name} (${meta.shortName}) — FAQ`,
    "",
    ...faqs.flatMap((f, idx) => [`## ${idx + 1}. ${f.q}`, "", f.a, ""]),
    "## Links",
    "",
    ...richSnippets.deepLinks.map((l) => `- ${l.markdown}`)
  ];
  return `${lines.join("\n")}\n`;
}

function buildJsonPayload(profile, route) {
  const { meta, benchmarks, faqs, cliCommands, dslSummary, packages, apiEndpoints, securityInvariants, clients, richSnippets } = content;
  if (profile === "coding") {
    return {
      schemaVersion: content.schemaVersion,
      profile: "coding",
      route,
      meta,
      cliCommands,
      dslSummary,
      packages,
      apiEndpoints,
      securityInvariants,
      benchmarks,
      clients,
      links: meta.links
    };
  }
  if (profile === "faq") {
    return {
      schemaVersion: content.schemaVersion,
      profile: "faq",
      route,
      meta,
      faqs: faqs.map((f) => ({ id: f.id, question: f.q, answer: f.a })),
      links: meta.links
    };
  }
  return {
    schemaVersion: content.schemaVersion,
    profile: "chat",
    route,
    meta,
    directAnswer: richSnippets.directAnswer,
    benchmarks,
    faqs: faqs.slice(0, 5).map((f) => ({ id: f.id, question: f.q, answer: f.a })),
    cliQuickstart: richSnippets.cliQuickstart,
    localApiSnippet: richSnippets.localApiSnippet,
    deepLinks: richSnippets.deepLinks,
    links: meta.links
  };
}

module.exports = function handler(req, res) {
  const method = (req && req.method ? String(req.method) : "GET").toUpperCase();
  const url = parseUrl(req);
  const userAgent = getHeader(req, "user-agent");
  const accept = getHeader(req, "accept");
  const profile = resolveProfile(url, userAgent);
  const route = (url.searchParams.get("route") || "home").trim().toLowerCase() === "docs" ? "docs" : "home";

  if (method !== "GET" && method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    setAgentHeaders(res, profile, "application/json; charset=utf-8");
    res.statusCode = 405;
    res.end(JSON.stringify({ ok: false, error: "method_not_allowed" }));
    return;
  }

  const format = resolveFormat(url, accept);
  const contentType = format === "json"
    ? "application/json; charset=utf-8"
    : "text/markdown; charset=utf-8";

  setAgentHeaders(res, profile, contentType);
  res.statusCode = 200;

  if (method === "HEAD") {
    res.end();
    return;
  }

  if (format === "json") {
    res.end(JSON.stringify(buildJsonPayload(profile, route), null, 2));
    return;
  }

  if (profile === "coding") {
    res.end(buildCodingMarkdown(route));
    return;
  }
  if (profile === "faq") {
    res.end(buildFaqMarkdown());
    return;
  }
  res.end(buildChatMarkdown(route));
};
