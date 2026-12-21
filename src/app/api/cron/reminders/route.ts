import { NextResponse } from "next/server";

// Disabled: reminders are sent by SMS exactly 24 hours before the meeting,
// not by WhatsApp on a daily cron.
export async function GET() {
  return NextResponse.json({ success: false, error: "WhatsApp reminders disabled" }, { status: 410 });
}
