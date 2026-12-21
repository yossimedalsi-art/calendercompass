import { NextResponse } from "next/server";
import { createVerify } from "crypto";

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
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const decode = (part: string) =>
    JSON.parse(Buffer.from(part.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));
  const header = decode(parts[0]);
  const claims = decode(parts[1]) as DecodedAdminClaims & { exp?: number };
  if (header.alg !== "RS256" || !header.kid) return null;
  const certsRes = await fetch(
    "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com",
    { cache: "no-store" }
  );
  if (!certsRes.ok) return null;
  const certs = (await certsRes.json()) as Record<string, string>;
  const cert = certs[header.kid];
  if (!cert) return null;
  const verifier = createVerify("RSA-SHA256");
  verifier.update(`${parts[0]}.${parts[1]}`);
  const signature = Buffer.from(parts[2].replace(/-/g, "+").replace(/_/g, "/"), "base64");
  if (!verifier.verify(cert, signature)) return null;
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "seocompasss";
  if (claims.aud !== projectId) return null;
  if (claims.iss !== `https://securetoken.google.com/${projectId}`) return null;
  if (!claims.exp || Number(claims.exp) * 1000 < Date.now()) return null;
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
