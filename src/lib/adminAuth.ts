import { NextResponse } from "next/server";

// Server-only admin auth via Firebase Auth (Google sign-in).
// The browser signs in with Google and sends the Firebase ID token as
// Authorization: Bearer <token>. The server verifies the token with
// Google's tokeninfo endpoint and requires a verified email on the
// allowlist. firebase-admin/auth is intentionally not used here: its
// jwks-rsa dependency require()s ESM-only jose and crashes every
// serverless request with ERR_REQUIRE_ESM.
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
  email_verified?: boolean | string;
  aud?: string;
  iss?: string;
  exp?: string;
}

export function isAllowedAdmin(
  claims: DecodedAdminClaims,
  allowlist: string[] = adminAllowlist()
): boolean {
  if (!claims.email) return false;
  if (claims.email_verified !== true && claims.email_verified !== "true") return false;
  return allowlist.includes(claims.email.trim().toLowerCase());
}

async function verifyIdToken(token: string): Promise<DecodedAdminClaims | null> {
  const res = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(token)}`,
    { cache: "no-store" }
  );
  if (!res.ok) return null;
  const claims = (await res.json()) as DecodedAdminClaims;
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (projectId && claims.aud !== projectId) return null;
  if (
    claims.iss !== "https://securetoken.google.com/" + projectId &&
    claims.iss !== "accounts.google.com" &&
    claims.iss !== "https://accounts.google.com"
  ) {
    return null;
  }
  if (claims.exp && Number(claims.exp) * 1000 < Date.now()) return null;
  return claims;
}

// Returns null when the request is authorized, or an error response.
export async function requireAdmin(request: Request): Promise<NextResponse | null> {
  const auth = request.headers.get("authorization");
  if (!auth?.startsWith("Bearer ") || auth.slice(7).trim().length === 0) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  let decoded: DecodedAdminClaims | null;
  try {
    decoded = await verifyIdToken(auth.slice(7).trim());
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!decoded) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isAllowedAdmin(decoded)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  return null;
}
