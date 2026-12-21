import { NextResponse } from "next/server";
import { getDaySlots } from "@/lib/booking-core";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Public: returns every slot in opening hours marked free or occupied.
// Occupied slots are shown as תפוס. No appointment PII leaves the server.
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const date = searchParams.get("date");
    const duration = Number(searchParams.get("duration")) || 60;
    if (!date) {
      return NextResponse.json({ error: "missing date" }, { status: 400 });
    }
    const allSlots = await getDaySlots(date, duration);
    const slots = allSlots.filter((s) => s.available).map((s) => s.time);
    return NextResponse.json({ slots, allSlots });
  } catch (error) {
    console.error("GET /api/availability error:", error);
    return NextResponse.json({ error: "Failed to load availability" }, { status: 500 });
  }
}
