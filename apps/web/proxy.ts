import { NextResponse, type NextRequest } from 'next/server'

/**
 * The app serves every page from one URL and switches language on the client
 * (localStorage "safar-locale"). Old links, and browsers that cached an earlier
 * locale redirect, still ask for /fr, /en, /ar or /es and used to get a 404.
 * Strip the prefix, remember the choice in a cookie and send the visitor to the
 * real page.
 */
const LOCALE_PREFIX = /^\/(en|fr|ar|es)(?:\/|$)/

export default function proxy(request: NextRequest) {
  const match = request.nextUrl.pathname.match(LOCALE_PREFIX)
  if (!match) return NextResponse.next()

  const locale = match[1]!
  const url = request.nextUrl.clone()
  const rest = request.nextUrl.pathname.slice(locale.length + 1)
  url.pathname = rest.length > 0 ? rest : '/'

  const response = NextResponse.redirect(url, 307)
  response.cookies.set('safar-locale', locale, {
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
    sameSite: 'lax',
  })
  return response
}

export const config = {
  matcher: ['/en', '/en/:path*', '/fr', '/fr/:path*', '/ar', '/ar/:path*', '/es', '/es/:path*'],
}
