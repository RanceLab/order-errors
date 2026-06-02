import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const username =
    process.env.BASIC_AUTH_USERNAME ??
    (process.env.NODE_ENV === "development" ? "admin" : undefined);
  const password =
    process.env.BASIC_AUTH_PASSWORD ??
    (process.env.NODE_ENV === "development" ? "admin" : undefined);

  if (!username || !password) {
    return new Response("Basic auth is not configured.", {
      status: 503,
    });
  }

  const authorization = request.headers.get("authorization");

  if (authorization?.startsWith("Basic ")) {
    const decodedAuthorization = Buffer.from(
      authorization.slice("Basic ".length),
      "base64",
    ).toString("utf8");
    const separatorIndex = decodedAuthorization.indexOf(":");
    const requestUsername = decodedAuthorization.slice(0, separatorIndex);
    const requestPassword = decodedAuthorization.slice(separatorIndex + 1);

    if (
      separatorIndex > -1 &&
      requestUsername === username &&
      requestPassword === password
    ) {
      return NextResponse.next();
    }
  }

  return new Response("Authentication required.", {
    headers: {
      "WWW-Authenticate": 'Basic realm="Order Errors", charset="UTF-8"',
    },
    status: 401,
  });
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
