import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "./i18n/routing";
import { SESSION_COOKIE } from "./lib/auth/tokens";

const intl = createMiddleware(routing);

const PUBLIC_PATHS = new Set(["login"]);

/**
 * 1. Locale routing (Hindi default, /hi /en /mr prefixes).
 * 2. Optimistic auth redirect: no session cookie → login page.
 *    This only improves UX; every page, action and route handler still verifies the
 *    session and permissions on the server.
 */
export default function proxy(request: NextRequest) {
  const segments = request.nextUrl.pathname.split("/").filter(Boolean);
  const [maybeLocale, page] = segments;
  const hasLocale = (routing.locales as readonly string[]).includes(maybeLocale ?? "");

  if (hasLocale && page && !PUBLIC_PATHS.has(page) && !request.cookies.has(SESSION_COOKIE)) {
    const url = request.nextUrl.clone();
    url.pathname = `/${maybeLocale}/login`;
    url.search = "";
    return NextResponse.redirect(url);
  }
  return intl(request);
}

export const config = {
  // Skip API routes, Next internals and files with an extension.
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};
