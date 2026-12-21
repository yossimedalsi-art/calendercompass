import { NextResponse } from "next/server";
import { getAdminApp } from "@/lib/firebaseAdmin";

// Server-only admin auth via Firebase Auth (Google sign-in).
// The browser signs in with Google and sends the Firebase ID token as
// Authorization: Bearer <token>. The server verifies the token with
// firebase-admin and requires a verified email on the allowlist.
// Allowlist: ADMIN_EMAILS env var (comma separated). When unset, only
// Yossi's own accounts are allowed. Anything else fails closed.
export const DEFAULT_ADMIN_EMAILS = [
  "yossimedalsi@gmail.com",
  "heartcompass3@gmail.com",
];

export function adminAllowlist(raw: string | undefined = process.env.ADMIN_EMAILS): string[] {
  const parsed = (raw ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  return parsed.length > 0 ? parsed : [...DEFAULT_ADMIN_EMAILS];
}

export interface DecodedAdminClaims {
  email?: string;
  email_verified?: boolean;
}

export function isAllowedAdmin(
  claims: DecodedAdminClaims,
  allowlist: string[] = adminAllowlist()
): boolean {
  if (!claims.email || claims.email_verified !== true) return false;
  return allowlist.includes(claims.email.trim().toLowerCase());
}

// Returns null when the request is authorized, or an error response.
export async function requireAdmin(request: Request): Promise<NextResponse | null> {
  const auth = request.headers.get("authorization");
  if (!auth?.startsWith("Bearer ") || auth.slice(7).trim().length === 0) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  let decoded: DecodedAdminClaims;
  try {
    const { getAuth } = await import("firebase-admin/auth");
    decoded = await getAuth(getAdminApp()).verifyIdToken(auth.slice(7).trim());
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isAllowedAdmin(decoded)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return null;
}
