/* Edge-cached GitHub repository stats proxy and live SVG Star badge for bdle.stream.
 * Keeps connect-src 'self' strict and shields GitHub API rate limits at CDN edge.
 */
"use strict";

const REPO_API = "https://api.github.com/repos/focusonyoursite/bloodstream";
const OK_CACHE_HEADER = "public, max-age=300, s-maxage=600, stale-while-revalidate=86400";
const ERR_CACHE_HEADER = "public, max-age=30, s-maxage=30";

function setCommonHeaders(res, cacheHeader, contentType) {
  res.setHeader("Content-Type", contentType || "application/json; charset=utf-8");
  res.setHeader("Cache-Control", cacheHeader);
  res.setHeader("X-Content-Type-Options", "nosniff");
}

function getQuery(req) {
  if (req && req.query && typeof req.query === "object") {
    return req.query;
  }
  const rawUrl = req && req.url ? String(req.url) : "/";
  try {
    const parsed = new URL(rawUrl, "https://bdle.stream");
    const out = {};
    parsed.searchParams.forEach(function (v, k) {
      out[k] = v;
    });
    return out;
  } catch (_) {
    return {};
  }
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function formatStarCount(stars) {
  if (typeof stars !== "number" || !Number.isFinite(stars) || stars < 0) {
    return "GITHUB";
  }
  if (stars >= 1000) {
    return (stars / 1000).toFixed(stars >= 10000 ? 0 : 1).replace(/\.0$/, "") + "k";
  }
  return String(Math.floor(stars));
}

function buildStarSvg(stars, opts) {
  const isLight = opts.theme === "light";
  const variant = opts.variant === "profile" ? "profile" : "repo";
  const lang = opts.lang === "nl" || opts.lang === "zh" ? opts.lang : "en";

  const labels = {
    repo: {
      en: "STAR THIS REPO",
      nl: "GEEF EEN STAR",
      zh: "点亮 STAR"
    },
    profile: {
      en: "STAR BLOODSTREAM",
      nl: "STAR BLOODSTREAM",
      zh: "STAR BLOODSTREAM"
    }
  };
  const label = labels[variant][lang];
  const countText = formatStarCount(stars);

  // Width calculation tuned for monospace glyphs (CJK slightly wider)
  const labelCharW = lang === "zh" ? 8.2 : 7.3;
  const estLabelW = Math.round(
    Array.from(label).reduce(function (acc, ch) {
      return acc + (ch.charCodeAt(0) > 0x7f ? 11.5 : labelCharW);
    }, 0)
  );
  const leftW = Math.max(122, 34 + estLabelW + 14);
  const rightW = Math.max(58, countText.length * 7.6 + 22);
  const width = leftW + rightW;
  const height = 34;

  const palette = isLight
    ? {
        bg: "#ffffff",
        bay: "#f4f5f7",
        border: "#cfd5e0",
        accent: "#c41834",
        clot: "#6e0b1a",
        ink: "#0c0e14",
        muted: "#4b5263"
      }
    : {
        bg: "#0e1015",
        bay: "#151923",
        border: "#2a303d",
        accent: "#f04862",
        clot: "#7a0d1e",
        ink: "#f3f5f8",
        muted: "#9aa2b1"
      };

  const starX = 19;
  const starY = 17;
  const safeLabel = escapeXml(label);
  const safeCount = escapeXml(countText);
  const aria = escapeXml(label + " (" + countText + ")");

  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="', width, '" height="', height,
    '" viewBox="0 0 ', width, " ", height, '" role="img" aria-label="', aria, '">',
    '<rect x="0.5" y="0.5" width="', width - 1, '" height="', height - 1, '" rx="5" fill="',
    palette.bg, '" stroke="', palette.border, '" stroke-width="1"/>',
    '<path d="M', leftW, ' 1 H', width - 5, ' A4 4 0 0 1 ', width - 1, ' 5 V', height - 5,
    ' A4 4 0 0 1 ', width - 5, ' ', height - 1, ' H', leftW, ' Z" fill="', palette.bay, '"/>',
    '<line x1="', leftW, '" y1="1" x2="', leftW, '" y2="', height - 1, '" stroke="', palette.border, '" stroke-width="1"/>',
    '<rect x="1" y="7" width="2.5" height="', height - 14, '" rx="1" fill="', palette.accent, '"/>',
    '<path d="M', starX, " ", starY - 6.8,
    " L", starX + 2.0, " ", starY - 2.3,
    " L", starX + 6.8, " ", starY - 1.9,
    " L", starX + 3.2, " ", starY + 1.3,
    " L", starX + 4.3, " ", starY + 6.1,
    " L", starX, " ", starY + 3.6,
    " L", starX - 4.3, " ", starY + 6.1,
    " L", starX - 3.2, " ", starY + 1.3,
    " L", starX - 6.8, " ", starY - 1.9,
    " L", starX - 2.0, " ", starY - 2.3,
    ' Z" fill="', palette.accent, '"/>',
    '<text x="33" y="21" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, Liberation Mono, monospace" font-size="11" font-weight="700" letter-spacing="0.06em" fill="',
    palette.ink, '">', safeLabel, "</text>",
    '<text x="', (leftW + rightW / 2).toFixed(1),
    '" y="21" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, Liberation Mono, monospace" font-size="11" font-weight="700" letter-spacing="0.04em" fill="',
    typeof stars === "number" ? palette.accent : palette.muted, '">', safeCount, "</text>",
    '<circle cx="', width - 10, '" cy="', height - 0.5, '" r="1.4" fill="', palette.clot, '"/>',
    '<circle cx="', width - 14.5, '" cy="', height - 0.5, '" r="0.9" fill="', palette.accent, '"/>',
    "</svg>"
  ].join("");
}

module.exports = async function handler(req, res) {
  const method = (req && req.method ? String(req.method) : "GET").toUpperCase();
  const query = getQuery(req);
  const wantSvg = String(query.format || "").toLowerCase() === "svg";
  const contentType = wantSvg ? "image/svg+xml; charset=utf-8" : "application/json; charset=utf-8";

  if (method !== "GET" && method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    setCommonHeaders(res, ERR_CACHE_HEADER, "application/json; charset=utf-8");
    res.statusCode = 405;
    res.end(JSON.stringify({ ok: false, error: "method_not_allowed" }));
    return;
  }

  if (method === "HEAD") {
    setCommonHeaders(res, OK_CACHE_HEADER, contentType);
    res.statusCode = 200;
    res.end();
    return;
  }

  let stars = null;
  let forks = null;
  let ok = false;

  try {
    const signal = typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
      ? AbortSignal.timeout(4000)
      : undefined;
    const upstream = await fetch(REPO_API, {
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "bdle.stream-stats"
      },
      signal
    });

    if (upstream.ok) {
      const data = await upstream.json();
      stars = typeof data.stargazers_count === "number" ? data.stargazers_count : null;
      forks = typeof data.forks_count === "number" ? data.forks_count : null;
      ok = true;
    }
  } catch (_) {
    ok = false;
  }

  setCommonHeaders(res, ok ? OK_CACHE_HEADER : ERR_CACHE_HEADER, contentType);
  res.statusCode = 200;

  if (wantSvg) {
    res.end(
      buildStarSvg(stars, {
        theme: String(query.theme || "dark").toLowerCase(),
        variant: String(query.variant || "repo").toLowerCase(),
        lang: String(query.lang || "en").toLowerCase()
      })
    );
    return;
  }

  res.end(JSON.stringify({ ok, stars, forks }));
};
