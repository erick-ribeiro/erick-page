// Production Worker for erick.page: language negotiation, article launch gate,
// www → apex 301, and static files from the bound R2 bucket.
const LAUNCH = "2026-12-09T11:00:00Z";
const DEFAULT_LANG = "en";
const CANONICAL_HOST = "erick.page";
const LANGS = {
  pt: { home: "/pt/", article: "/pt/ia-em-qa-e-processo/" },
  en: { home: "/en/", article: "/en/ai-in-qa-is-a-process/" },
  es: { home: "/es/", article: "/es/ia-en-qa-es-proceso/" },
};
const NEUTRAL = {
  "/": "home",
  "/textos/ia-em-qa-e-processo/": "article",
};
const SUPPORTED = Object.keys(LANGS);
const LAUNCH_MS = Date.parse(LAUNCH);
const MIME = {
  html: "text/html; charset=utf-8",
  txt: "text/plain; charset=utf-8",
  xml: "application/xml",
  png: "image/png",
  ico: "image/x-icon",
  svg: "image/svg+xml",
  css: "text/css",
  js: "application/javascript",
  json: "application/json",
  webp: "image/webp",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  woff2: "font/woff2",
};

function pickLanguage(header) {
  const prefs = String(header || "")
    .split(",")
    .map((part, index) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      const weight = q === undefined ? 1 : Number.parseFloat(q.slice(2));
      return { lang: tag.trim().slice(0, 2).toLowerCase(), weight: Number.isFinite(weight) ? weight : 0, index };
    })
    .filter((p) => p.lang && p.weight > 0)
    .sort((a, b) => b.weight - a.weight || a.index - b.index);
  for (const p of prefs) if (SUPPORTED.includes(p.lang)) return p.lang;
  return DEFAULT_LANG;
}

function beforeLaunch(now) {
  return now < LAUNCH_MS;
}

function normalise(pathname) {
  const last = pathname.split("/").pop();
  return pathname.endsWith("/") || last.includes(".") ? pathname : `${pathname}/`;
}

function resolveRoute(url, acceptLanguage, now) {
  const path = normalise(url.pathname);
  const kind = NEUTRAL[path];
  if (kind) {
    const lang = pickLanguage(acceptLanguage);
    const target = kind === "article" && beforeLaunch(now) ? LANGS[lang].home : LANGS[lang][kind];
    return target + url.search;
  }
  if (beforeLaunch(now)) {
    const lang = SUPPORTED.find((k) => LANGS[k].article === path);
    if (lang) return LANGS[lang].home + url.search;
  }
  return null;
}

function objectKey(pathname) {
  let p = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
  if (p.endsWith("/")) p += "index.html";
  return p;
}

function fingerprinted(key) {
  return /\.[0-9a-f]{8}\.[a-z0-9]+$/i.test(key);
}

function extraHeaders(key) {
  const headers = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Frame-Options": "DENY",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), interest-cohort=()",
  };
  // HTML must be revalidated so the next visit picks up the new fingerprinted URLs.
  // CSS and JS are inline, so they travel with the HTML.
  if (key.endsWith(".html")) headers["Cache-Control"] = "no-cache";
  else if (fingerprinted(key)) headers["Cache-Control"] = "public, max-age=31536000, immutable";
  else if (key.startsWith("assets/")) headers["Cache-Control"] = "no-cache";
  return headers;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.hostname === `www.${CANONICAL_HOST}`) {
      return new Response(null, {
        status: 301,
        headers: {
          Location: `https://${CANONICAL_HOST}${url.pathname}${url.search}`,
          "Cache-Control": "public, max-age=3600",
        },
      });
    }

    const location = resolveRoute(url, request.headers.get("Accept-Language"), Date.now());
    if (location !== null) {
      return new Response(null, {
        status: 302,
        headers: {
          Location: location,
          Vary: "Accept-Language",
          "Cache-Control": "private, no-store",
        },
      });
    }

    let key = objectKey(url.pathname);
    let obj = await env.BUCKET.get(key);
    if (!obj && !key.endsWith("index.html") && !key.split("/").pop().includes(".")) {
      obj = await env.BUCKET.get(`${key}/index.html`);
      if (obj) key = `${key}/index.html`;
    }
    if (!obj) {
      const notFound = await env.BUCKET.get("404.html");
      return new Response(notFound ? notFound.body : "Not found", {
        status: 404,
        headers: { "Content-Type": "text/html; charset=utf-8", ...extraHeaders("404.html") },
      });
    }

    const ext = key.split(".").pop();
    const type = MIME[ext] || obj.httpMetadata?.contentType || "application/octet-stream";
    return new Response(obj.body, {
      status: 200,
      headers: { "Content-Type": type, ...extraHeaders(key) },
    });
  },
};
