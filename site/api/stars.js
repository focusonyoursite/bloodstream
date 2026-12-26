/* Edge-cached GitHub repository stats proxy for bdle.stream.
 * Keeps connect-src 'self' strict and shields GitHub API rate limits at CDN edge.
 */
"use strict";

const REPO_API = "https://api.github.com/repos/focusonyoursite/bloodstream";
const CACHE_HEADER = "public, max-age=300, s-maxage=600, stale-while-revalidate=86400";

function setCommonHeaders(res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", CACHE_HEADER);
  res.setHeader("X-Content-Type-Options", "nosniff");
}

module.exports = async function handler(req, res) {
  const method = (req && req.method ? String(req.method) : "GET").toUpperCase();
  if (method !== "GET" && method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.statusCode = 405;
    res.end(JSON.stringify({ ok: false, error: "method_not_allowed" }));
    return;
  }

  setCommonHeaders(res);

  if (method === "HEAD") {
    res.statusCode = 200;
    res.end();
    return;
  }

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

    if (!upstream.ok) {
      res.statusCode = 200;
      res.end(JSON.stringify({ ok: false, stars: null, forks: null }));
      return;
    }

    const data = await upstream.json();
    const stars = typeof data.stargazers_count === "number" ? data.stargazers_count : null;
    const forks = typeof data.forks_count === "number" ? data.forks_count : null;
    res.statusCode = 200;
    res.end(JSON.stringify({ ok: true, stars, forks }));
  } catch (_) {
    res.statusCode = 200;
    res.end(JSON.stringify({ ok: false, stars: null, forks: null }));
  }
};
