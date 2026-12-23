import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { getPublicSettings } from "@/lib/booking-core";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Automation-only endpoint for Muse's SMS sender. Protected by a bearer
// secret in AUTOMATION_SECRET. Returns only appointments that still need a
// confirmation SMS, or a reminder due within 24 hours, and lets the sender
// mark a message sent after a successful send. No browser sign-in needed,
// which is why this exists: scheduled browser runs kept waiting on approval.
function authorized(request: Request): boolean {
  const secret = process.env.AUTOMATION_SECRET;
  if (!secret) return false;
  const header = request.headers.get("authorization") || "";
  return header === `Bearer ${secret}`;
}

function israelNowFakeUtcMs(): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jerusalem",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(new Date());
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
}

export async function GET(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const db = getAdminDb();
    const [snap, settings] = await Promise.all([
      db.collection("appointments").get(),
      getPublicSettings(),
    ]);
    const now = israelNowFakeUtcMs();
    const pending: Record<string, unknown>[] = [];

    for (const doc of snap.docs) {
      const a = doc.data() as Record<string, unknown>;
      if (a.isPrivate === true) continue;
      const date = String(a.date || "");
      const time = String(a.time || "");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) continue;
      const [y, m, d] = date.split("-").map(Number);
      const [h, min] = time.split(":").map(Number);
      const startMs = Date.UTC(y, m - 1, d, h, min);
      if (startMs <= now) continue;

      const base = {
        id: doc.id,
        name: a.name || "",
        phone: a.phone || "",
        date,
        time,
        serviceName: a.serviceName || a.topic || "",
        language: a.language === "en" ? "en" : "he",
        price: a.price ?? null,
        paymentStatus: a.paymentStatus || "unpaid",
        isNewClient: a.isNewClient ?? null,
      };
      if (a.smsConfirmationStatus === "pending") {
        pending.push({ ...base, kind: "confirmation" });
      }
      if (a.smsReminderStatus === "pending" && startMs - now <= 24 * 60 * 60 * 1000) {
        pending.push({ ...base, kind: "reminder" });
      }
    }

    return NextResponse.json({
      pending,
      bitLink: settings.payment?.bitLink || "",
    });
  } catch (error) {
    console.error("GET /api/automation error:", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const body = await request.json();
    const { id, kind, action } = body as { id?: string; kind?: string; action?: string };
    const db = getAdminDb();
    if (action === "cleanup_tests") {
      const snap = await db.collection("appointments").get();
      const deleted: string[] = [];
      for (const doc of snap.docs) {
        const a = doc.data() as Record<string, unknown>;
        const phone = String(a.phone || "").replace(/\D/g, "");
        const isOwner = phone.endsWith("544580285");
        const isKerenTest = phone.endsWith("547243558") && a.date === "2026-12-25" && a.time === "11:00";
        if (!isOwner && !isKerenTest) continue;
        await doc.ref.delete();
        if (a.date && a.time) {
          await db.collection("slots").doc(`${a.date}_${a.time}`).delete().catch(() => {});
        }
        deleted.push(doc.id);
      }
      const clients = await db.collection("clients").get().catch(() => null);
      let clientsDeleted = 0;
      if (clients) {
        for (const doc of clients.docs) {
          const c = doc.data() as Record<string, unknown>;
          const phone = String(c.phone || doc.id || "").replace(/\D/g, "");
          if (phone.endsWith("544580285")) { await doc.ref.delete(); clientsDeleted++; }
        }
      }
      return NextResponse.json({ success: true, deleted: deleted.length, clientsDeleted });
    }
    if (action === "set_block_owner") {
      const ref = db.collection("config").doc("settings");
      const snap = await ref.get();
      const data = (snap.data() || {}) as Record<string, unknown>;
      const automation = { ...((data.automation as Record<string, unknown>) || {}), blockOwnerSms: true, ownerPhone: "0544580285" };
      await ref.set({ automation }, { merge: true });
      return NextResponse.json({ success: true, blockOwnerSms: true });
    }
    const fieldName =
      kind === "confirmation" ? "smsConfirmationStatus" :
      kind === "reminder" ? "smsReminderStatus" : null;
    if (!id || !fieldName) {
      return NextResponse.json({ error: "Missing id or kind" }, { status: 400 });
    }
    await getAdminDb().collection("appointments").doc(id).update({
      [fieldName]: "sent",
      [`${fieldName}At`]: FieldValue.serverTimestamp(),
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("POST /api/automation error:", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
