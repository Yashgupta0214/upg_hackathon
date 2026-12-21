import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ADMIN_COOKIE_NAME,
  adminCookieOptions,
  createAdminSessionCookieValue,
  isAdminPasswordConfigured,
  verifyAdminPassword,
  verifyAdminSessionCookie,
} from "../../../../../lib/admin-session";
import { errorResponse } from "../../../../../lib/errors";

const loginSchema = z.object({
  password: z.string().min(1).max(256),
}).strict();

export const runtime = "nodejs";

export async function GET(request: Request) {
  return NextResponse.json(
    {
      data: {
        configured: isAdminPasswordConfigured(),
        authenticated: verifyAdminSessionCookie(request.headers),
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  if (!isAdminPasswordConfigured()) {
    return errorResponse(503, "ADMIN_PASSWORD_NOT_CONFIGURED", "Set ADMIN_PASSWORD on the server to enable password sign-in.");
  }
  const parsed = loginSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return errorResponse(400, "INVALID_PASSWORD", "Enter the admin password.");
  }
  if (!verifyAdminPassword(parsed.data.password)) {
    return errorResponse(401, "INVALID_CREDENTIALS", "Incorrect admin password.");
  }
  const response = NextResponse.json(
    { data: { authenticated: true, role: "admin" } },
    { headers: { "Cache-Control": "no-store" } },
  );
  response.cookies.set(ADMIN_COOKIE_NAME, createAdminSessionCookieValue(), adminCookieOptions());
  return response;
}

export async function DELETE() {
  const response = NextResponse.json(
    { data: { authenticated: false } },
    { headers: { "Cache-Control": "no-store" } },
  );
  response.cookies.set(ADMIN_COOKIE_NAME, "", { ...adminCookieOptions(), maxAge: 0 });
  return response;
}
