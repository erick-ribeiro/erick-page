// Language negotiation and the article launch gate. Pure functions, no I/O.
import { LANGS, NEUTRAL, LAUNCH, DEFAULT_LANG } from './site.config.mjs';

const SUPPORTED = Object.keys(LANGS);
const LAUNCH_MS = Date.parse(LAUNCH);

/**
 * Picks the site language from an Accept-Language header, honouring q-values.
 * Only the primary subtag matters: pt-PT and pt-BR both get Portuguese.
 * @param {string | null | undefined} header
 * @returns {'pt' | 'en' | 'es'}
 */
export function pickLanguage(header) {
  const prefs = String(header || '')
    .split(',')
    .map((part, index) => {
      const [tag, ...params] = part.trim().split(';');
      const q = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
      const weight = q === undefined ? 1 : Number.parseFloat(q.slice(2));
      return { lang: tag.trim().slice(0, 2).toLowerCase(), weight: Number.isFinite(weight) ? weight : 0, index };
    })
    .filter((p) => p.lang && p.weight > 0)
    .sort((a, b) => b.weight - a.weight || a.index - b.index);
  for (const p of prefs) if (SUPPORTED.includes(p.lang)) return p.lang;
  return DEFAULT_LANG;
}

/** True while the article is not public yet. */
export function beforeLaunch(now) {
  return now < LAUNCH_MS;
}

function normalise(pathname) {
  const last = pathname.split('/').pop();
  return pathname.endsWith('/') || last.includes('.') ? pathname : `${pathname}/`;
}

/**
 * Decides whether a request must be redirected.
 * - Neutral URLs go to the page in the visitor's language.
 * - Before launch, every article URL goes to the home page in the same language.
 * @param {URL} url
 * @param {string | null} acceptLanguage
 * @param {number} now epoch milliseconds
 * @returns {string | null} the Location to redirect to, or null to serve the file as is
 */
export function resolveRoute(url, acceptLanguage, now) {
  const path = normalise(url.pathname);
  const kind = NEUTRAL[path];
  if (kind) {
    const lang = pickLanguage(acceptLanguage);
    const target = kind === 'article' && beforeLaunch(now) ? LANGS[lang].home : LANGS[lang][kind];
    return target + url.search;
  }
  if (beforeLaunch(now)) {
    const lang = SUPPORTED.find((k) => LANGS[k].article === path);
    if (lang) return LANGS[lang].home + url.search;
  }
  return null;
}

/**
 * Browser fallback used by the neutral pages when the server function is not running.
 * Serialised into the page by the build, so it must stay self-contained (no outer references).
 * @param {readonly string[]} languages navigator.languages
 * @param {Record<string, string>} targets language -> path
 */
export function pickFromNavigator(languages, targets) {
  for (const tag of languages) {
    const lang = String(tag).slice(0, 2).toLowerCase();
    if (targets[lang]) return targets[lang];
  }
  return targets.en;
}
