import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { createChildLogger } from "@/lib/logger";

const log = createChildLogger("proxy");

export async function proxy(request: NextRequest) {
  let session = null;

  try {
    session = await auth.api.getSession({
      headers: request.headers,
    });
  } catch (err) {
    log.error(
      { err, pathname: request.nextUrl.pathname },
      "Session lookup failed in proxy; failing closed"
    );
    session = null;
  }

  if (!session?.user?.id) {
    log.warn(
      { pathname: request.nextUrl.pathname },
      "Unauthenticated route access redirected to sign-in"
    );
    return NextResponse.redirect(new URL("/", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/mobilepos/:path*",
    "/primopredaja/:path*",
    "/settings/:path*",
    "/admin/:path*",
    "/security/:path*",
    "/infrastructure/:path*",
    "/status/:path*",
  ],
};

