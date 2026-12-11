import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { createChildLogger } from "@/lib/logger";

const log = createChildLogger("proxy");

function resolveSafeRedirectUrl(request: NextRequest, targetPath: string): URL {
  const forwardedHost = request.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();
  const forwardedProtoRaw = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  const safeProto =
    forwardedProtoRaw === "http" || forwardedProtoRaw === "https"
      ? forwardedProtoRaw
      : null;

  if (forwardedHost && /^[a-z0-9.-]+(:\d{1,5})?$/i.test(forwardedHost)) {
    const proto =
      safeProto ?? (request.nextUrl.protocol === "https:" ? "https" : "http");
    try {
      return new URL(targetPath, `${proto}://${forwardedHost}`);
    } catch {
      // fall through to request.url
    }
  }

  return new URL(targetPath, request.url);
}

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
      {
        pathname: request.nextUrl.pathname,
        ipAddress:
          request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
          request.headers.get("x-real-ip")?.trim() ??
          null,
      },
      "Unauthenticated route access redirected to sign-in"
    );
    return NextResponse.redirect(resolveSafeRedirectUrl(request, "/"));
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

