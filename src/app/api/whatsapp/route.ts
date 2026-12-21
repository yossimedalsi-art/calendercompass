import { NextResponse } from "next/server";

// Disabled: confirmations and reminders go by SMS from Yossi's own number.
// The WhatsApp Business API is not verified yet, and this route was public.
export async function POST() {
  return NextResponse.json({ success: false, sent: false, error: "WhatsApp disabled" }, { status: 410 });
}
