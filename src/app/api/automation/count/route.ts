import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebaseAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Public count only, no personal data. A lightweight watcher polls this
// every minute and wakes the SMS sender only when something is pending,
// so confirmations go out within about a minute of booking.
export async function GET() {
  try {
    const snap = await getAdminDb().collection("appointments").get();
    const now = Date.now();
    let count = 0;
    for (const doc of snap.docs) {
      const a = doc.data() as Record<string, unknown>;
      if (a.isPrivate === true) continue;
      const date = String(a.date || "");
      const time = String(a.time || "");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) continue;
      const start = new Date(`${date}T${time}:00+02:00`).getTime();
      if (start <= now) continue;
      if (a.smsConfirmationStatus === "pending") count++;
      if (a.smsReminderStatus === "pending" && start - now <= 24 * 60 * 60 * 1000) count++;
    }
    return NextResponse.json({ count });
  } catch {
    return NextResponse.json({ count: 0 }, { status: 500 });
  }
}
