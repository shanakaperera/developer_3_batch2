/**
 * Vercel Routing Middleware (Zero external libraries)
 *
 * Intercepts incoming requests for *.b<M>.dev<N>.mustmade.com (and
 * *.dev<N>.mustmade.com), extracts the preview subdomain identifier, and
 * rewrites the request internally to the matching preview folder
 * (e.g. /preview-49959/...).
 */

const PROD_HOST_PATTERN =
  /^(?!b\d+\.dev\d+\.mustmade\.com$)(?<preview>[a-zA-Z0-9-]+)\.(?:b\d+\.)?dev\d+\.mustmade\.com$/i;
const LOCAL_HOST_PATTERN =
  /^(?<preview>preview-[a-zA-Z0-9-]+)\.(?:b\d+\.)?localhost$/i;

/**
 * Extracts the preview folder identifier from the incoming Host header.
 * Examples:
 *   "preview-49959.b1.dev3.mustmade.com" -> "preview-49959"
 *   "preview-43859uf9u54.b2.dev2.mustmade.com" -> "preview-43859uf9u54"
 *   "preview-49959.dev3.mustmade.com" -> "preview-49959"
 *   "b1.dev3.mustmade.com" -> null
 *   "dev3.mustmade.com" -> null
 */
function getPreviewId(hostHeader) {
  if (!hostHeader) return null;

  const hostname = hostHeader.split(',')[0].trim().replace(/:\d+$/, '');
  const match =
    hostname.match(PROD_HOST_PATTERN) || hostname.match(LOCAL_HOST_PATTERN);

  return match?.groups?.preview ?? null;
}

function passThrough() {
  return new Response(null, {
    headers: {
      'x-middleware-next': '1',
    },
  });
}

export default function middleware(request) {
  const url = new URL(request.url);

  // Allow Vercel internal paths and SSL/ACME verification challenges through untouched
  if (
    url.pathname.startsWith('/_vercel/') ||
    url.pathname.startsWith('/.well-known/')
  ) {
    return passThrough();
  }

  const hostHeader =
    request.headers.get('x-forwarded-host') ||
    request.headers.get('host') ||
    url.hostname;

  const previewId = getPreviewId(hostHeader);

  // Pass through if accessed via default *.vercel.app URL or bare domain
  if (!previewId) {
    return passThrough();
  }

  // Guard against double-rewriting if path already points into the preview folder
  if (
    url.pathname === `/${previewId}` ||
    url.pathname.startsWith(`/${previewId}/`)
  ) {
    return passThrough();
  }

  // Rewrite "/" -> "/<previewId>/index.html" and "/assets/..." -> "/<previewId>/assets/..."
  const rewrittenPathname =
    url.pathname === '/' || url.pathname === ''
      ? `/${previewId}/index.html`
      : `/${previewId}${url.pathname}`;

  const destination = new URL(rewrittenPathname + url.search, request.url);

  return new Response(null, {
    headers: {
      'x-middleware-rewrite': destination.toString(),
    },
  });
}

export const config = {
  matcher: ['/((?!_vercel/|\\.well-known/).*)'],
};
