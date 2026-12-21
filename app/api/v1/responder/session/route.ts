import { NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "../../../../../lib/errors";
import {
  RESPONDER_COOKIE_NAME,
  createResponderSessionCookieValue,
  isResponderPasswordConfigured,
  responderCookieOptions,
  verifyResponderPassword,
  verifyResponderSessionCookie,
} from "../../../../../lib/responder-session";

const loginSchema = z.object({
  password: z.string().min(1).max(256),
}).strict();

export const runtime = "nodejs";

export async function GET(request: Request) {
  return NextResponse.json(
    {
      data: {
        configured: isResponderPasswordConfigured(),
        authenticated: verifyResponderSessionCookie(request.headers),
        using_admin_password: Boolean(!process.env.RESPONDER_PASSWORD && process.env.ADMIN_PASSWORD),
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  if (!isResponderPasswordConfigured()) {
    return errorResponse(
      503,
      "RESPONDER_PASSWORD_NOT_CONFIGURED",
      "Set RESPONDER_PASSWORD (or ADMIN_PASSWORD) on the server to enable responder sign-in.",
    );
  }
  const parsed = loginSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return errorResponse(400, "INVALID_PASSWORD", "Enter the responder password.");
  }
  if (!verifyResponderPassword(parsed.data.password)) {
    return errorResponse(401, "INVALID_CREDENTIALS", "Incorrect responder password.");
  }
  const response = NextResponse.json(
    { data: { authenticated: true, role: "authority" } },
    { headers: { "Cache-Control": "no-store" } },
  );
  response.cookies.set(RESPONDER_COOKIE_NAME, createResponderSessionCookieValue(), responderCookieOptions());
  return response;
}

export async function DELETE() {
  const response = NextResponse.json(
    { data: { authenticated: false } },
    { headers: { "Cache-Control": "no-store" } },
  );
  response.cookies.set(RESPONDER_COOKIE_NAME, "", { ...responderCookieOptions(), maxAge: 0 });
  return response;
}
