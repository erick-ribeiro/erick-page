// Single source of truth for languages, routes and the article launch date.
// Read by the build (scripts/build.mjs), by the Cloudflare Pages function (functions/_middleware.js)
// and by the tests.

export const SITE = 'https://erick.page';

/** The article goes live on 9 Dec 2026, 08:00 in São Paulo (UTC-3). */
export const LAUNCH = '2026-12-09T11:00:00Z';

/** Used when the device language is neither Portuguese nor Spanish. */
export const DEFAULT_LANG = 'en';

export const LANGS = {
  pt: {
    html: 'pt-BR',
    og: 'pt_BR',
    home: '/pt/',
    article: '/pt/ia-em-qa-e-processo/',
    soon: 'Em breve · 9 de dezembro',
  },
  en: {
    html: 'en',
    og: 'en_US',
    home: '/en/',
    article: '/en/ai-in-qa-is-a-process/',
    soon: 'Coming December 9',
  },
  es: {
    html: 'es',
    og: 'es_LA',
    home: '/es/',
    article: '/es/ia-en-qa-es-proceso/',
    soon: 'Próximamente · 9 de diciembre',
  },
};

/** Language-neutral URLs: each one sends the visitor to the page in their device language. */
export const NEUTRAL = {
  '/': 'home',
  '/textos/ia-em-qa-e-processo/': 'article',
};
