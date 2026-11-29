// Cloudflare Pages middleware: sends neutral URLs to the visitor's language (Accept-Language)
// and holds the article back until the launch date. Every other request is served as a static file.
import { resolveRoute } from '../src/lang.mjs';

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const location = resolveRoute(url, context.request.headers.get('Accept-Language'), Date.now());
  if (location === null) return context.next();
  return new Response(null, {
    status: 302,
    headers: {
      Location: location,
      Vary: 'Accept-Language',
      'Cache-Control': 'private, no-store',
    },
  });
}
