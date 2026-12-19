import { type NextRequest, NextResponse } from "next/server";

/*
 * Garde légère : sans cookie de session, les pages du back-office renvoient à la connexion.
 * La vraie vérification reste côté API (chaque route contrôle la session et le rôle).
 */
const SESSION_COOKIES = ["better-auth.session_token", "__Secure-better-auth.session_token"];

export function proxy(request: NextRequest) {
  const signedIn = SESSION_COOKIES.some((name) => request.cookies.has(name));
  if (!signedIn) {
    return NextResponse.redirect(new URL("/connexion", request.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ["/", "/restaurants/:path*", "/r/:path*"] };
