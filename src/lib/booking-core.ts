import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "./firebaseAdmin";
import { isShabbatOrHoliday } from "./hebcal";
import type { SystemSettings } from "./settings";
import type { BookingLanguage } from "./booking-language";

// Server-side mirror of the default settings (kept here so this module never
// imports the client Firebase SDK).
const DEFAULT_SETTINGS: SystemSettings = {
  services: [
    { id: "first", name: "מפגש ראשון, מיפוי והיכרות", durationMinutes: 60, price: 180, bufferMinutes: 30 },
    { id: "personal", name: "אימון רגשי להתפתחות אישית", durationMinutes: 60, price: 350, bufferMinutes: 30 },
    { id: "youth", name: "אימון רגשי לנוער", durationMinutes: 60, price: 350, bufferMinutes: 30 },
    { id: "couples", name: "אימון רגשי זוגי", durationMinutes: 60, price: 350, bufferMinutes: 30 },
    { id: "parents", name: "הדרכת הורים", durationMinutes: 60, price: 350, bufferMinutes: 30 },
  ],
  schedule: {
    0: { active: true, start: "09:00", end: "16:00" },
    1: { active: true, start: "09:00", end: "16:00" },
    2: { active: true, start: "09:00", end: "16:00" },
    3: { active: true, start: "09:00", end: "16:00" },
    4: { active: true, start: "09:00", end: "14:00" },
    5: { active: false, start: "09:00", end: "12:00" },
    6: { active: false, start: "09:00", end: "12:00" },
  },
};

export async function getPublicSettings(): Promise<SystemSettings> {
  const ref = getAdminDb().collection("config").doc("settings");
  const snap = await ref.get();
  if (snap.exists) return snap.data() as SystemSettings;
  await ref.set(DEFAULT_SETTINGS);
  return DEFAULT_SETTINGS;
}

// Parse a "YYYY-MM-DD" string into a timezone-stable UTC-noon Date and weekday.
// The client sends its own local date string, so no toISOString() drift here.
function parseDateString(dateStr: string) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const noonUtc = new Date(Date.UTC(y, m - 1, d, 12));
  const dayOfWeek = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return { y, m, d, noonUtc, dayOfWeek };
}

// Clients must book at least this many hours ahead. 24 (not the old 36) so
// tomorrow afternoon is bookable and today always looks full. Yossi, 2026-12-21.
const MIN_LEAD_HOURS = 24;

// Both sides of the lead-time check are expressed as a "fake UTC" timestamp
// built from Israel wall-clock components, so the comparison is correct
// regardless of the server's own timezone or DST — no real timezone math
// needed since both sides use the same (fake) representation.
function israelNowAsFakeUtcMs(): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jerusalem",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(new Date());
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
}

function isWithinMinLeadTime(y: number, m: number, d: number, slotStartMin: number): boolean {
  const slotAsFakeUtcMs = Date.UTC(y, m - 1, d, Math.floor(slotStartMin / 60), slotStartMin % 60);
  return slotAsFakeUtcMs - israelNowAsFakeUtcMs() < MIN_LEAD_HOURS * 60 * 60 * 1000;
}

const DEFAULT_BUFFER_MINUTES = 30;
function bufferForDuration(durationMinutes: number, settings: SystemSettings): number {
  const matchingService = settings.services.find((s) => s.durationMinutes === durationMinutes);
  return matchingService?.bufferMinutes ?? DEFAULT_BUFFER_MINUTES;
}

// Builds two views of a day's appointments:
// - occupiedMinutes: each appointment's actual [start, end) — no buffer.
// - blockedMinutes: [start, end + buffer) — the appointment's own time plus
//   the rest period required after it, for whichever service matches its duration.
// Shared by getAvailableSlots (display) and bookAppointment (write-time
// enforcement) so the two can never drift apart.
function buildBlockedMinutes(
  appointments: { time?: string; durationMinutes?: number }[],
  settings: SystemSettings
): { blockedMinutes: Set<number>; occupiedMinutes: Set<number> } {
  const blockedMinutes = new Set<number>();
  const occupiedMinutes = new Set<number>();
  appointments.forEach((apt) => {
    if (!apt.time) return;
    const [h, m] = apt.time.split(':').map(Number);
    const aptStartMin = h * 60 + m;
    const aptDuration = apt.durationMinutes || 60;
    const aptEndMin = aptStartMin + aptDuration;
    const blockedUntil = aptEndMin + bufferForDuration(aptDuration, settings);

    for (let min = aptStartMin; min < aptEndMin; min++) occupiedMinutes.add(min);
    for (let min = aptStartMin; min < blockedUntil; min++) blockedMinutes.add(min);
  });
  return { blockedMinutes, occupiedMinutes };
}

// A candidate slot is available only if: (a) it doesn't fall within an
// existing appointment's own time-plus-buffer, AND (b) its own
// time-plus-buffer doesn't run into the start of an existing appointment
// that comes right after it. Without (b), a new booking placed just before
// an existing one would leave no rest gap at all.
function isSlotFree(
  startMin: number,
  durationMinutes: number,
  candidateBuffer: number,
  blockedMinutes: Set<number>,
  occupiedMinutes: Set<number>
): boolean {
  for (let min = startMin; min < startMin + durationMinutes; min++) {
    if (blockedMinutes.has(min)) return false;
  }
  for (let min = startMin + durationMinutes; min < startMin + durationMinutes + candidateBuffer; min++) {
    if (occupiedMinutes.has(min)) return false;
  }
  return true;
}

function addBlockedWindows(
  blockedMinutes: Set<number>,
  occupiedMinutes: Set<number>,
  settings: SystemSettings,
  dayOfWeek: number
) {
  for (const win of settings.schedule[dayOfWeek]?.blocked || []) {
    const [sh, sm] = win.start.split(":").map(Number);
    const [eh, em] = win.end.split(":").map(Number);
    for (let min = sh * 60 + sm; min < eh * 60 + em; min++) {
      blockedMinutes.add(min);
      occupiedMinutes.add(min);
    }
  }
}

export interface DaySlot {
  time: string;
  available: boolean;
}

// All slots in the day's opening hours, each marked free or occupied.
// Occupied includes real appointments and recurring blocked windows, which
// Yossi wants shown as תפוס (occupied), not as closed or hidden.
export async function getDaySlots(
  dateStr: string,
  durationMinutes = 60
): Promise<DaySlot[]> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return [];

  const { y, m: month, d, noonUtc, dayOfWeek } = parseDateString(dateStr);
  if (isShabbatOrHoliday(noonUtc)) return [];

  const settings = await getPublicSettings();
  const daySchedule = settings.schedule[dayOfWeek];
  if (!daySchedule || !daySchedule.active) return [];

  const snap = await getAdminDb()
    .collection("appointments")
    .where("date", "==", dateStr)
    .get();

  const { blockedMinutes, occupiedMinutes } = buildBlockedMinutes(
    snap.docs.map((doc) => doc.data() as { time?: string; durationMinutes?: number }),
    settings
  );
  addBlockedWindows(blockedMinutes, occupiedMinutes, settings, dayOfWeek);
  const candidateBuffer = bufferForDuration(durationMinutes, settings);

  const [startHour, startMin] = daySchedule.start.split(":").map(Number);
  const [endHour, endMin] = daySchedule.end.split(":").map(Number);
  let cur = startHour * 60 + startMin;
  const end = endHour * 60 + endMin;

  const slots: DaySlot[] = [];
  while (cur + durationMinutes <= end) {
    const h = String(Math.floor(cur / 60)).padStart(2, "0");
    const mm = String(cur % 60).padStart(2, "0");
    const t = `${h}:${mm}`;

    const isAvailable =
      !isWithinMinLeadTime(y, month, d, cur) &&
      isSlotFree(cur, durationMinutes, candidateBuffer, blockedMinutes, occupiedMinutes);

    slots.push({ time: t, available: isAvailable });
    cur += durationMinutes;
  }
  return slots;
}

export async function getAvailableSlots(
  dateStr: string,
  durationMinutes = 60
): Promise<string[]> {
  const slots = await getDaySlots(dateStr, durationMinutes);
  return slots.filter((s) => s.available).map((s) => s.time);
}

export interface BookingInput {
  date: string; // YYYY-MM-DD (client local)
  time: string; // HH:mm
  name: string;
  phone: string;
  email?: string;
  topic: string;
  durationMinutes?: number;
  serviceId?: string;
  language?: BookingLanguage;
  bypassLeadTime?: boolean; // admin booking a follow-up for a client
}

// Normalize an Israeli phone to local 05xxxxxxxx form so the same person
// is recognized whether they typed 054..., +97254... or 97254... with
// spaces or dashes. Returns "" when there are no digits.
export function normalizePhone(raw: string): string {
  const digits = (raw || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("972") && digits.length >= 11) return `0${digits.slice(3)}`;
  return digits;
}

function phoneVariants(normalized: string): string[] {
  if (!normalized) return [];
  const intl = normalized.startsWith("0") ? `972${normalized.slice(1)}` : normalized;
  return Array.from(new Set([normalized, intl, `+${intl}`]));
}

export interface BookingResult {
  id: string;
  price: number;
  isNewClient: boolean;
  smsConfirmationStatus: "pending" | "blocked_owner";
}

// Atomic booking: a per-slot lock doc guarantees one booking per slot even
// under concurrent requests. The appointment itself gets an unguessable random
// id (used for the cancel link).
//
// Price is decided by client history, not by which service was clicked
// (Yossi, 2026-12-21): a first-time phone number gets the reduced first
// meeting price, a phone already in the client base or with a previous
// appointment gets the regular price. This also stops a returning client
// from rebooking the reduced first meeting.
//
// Every booking is queued for SMS confirmation and a reminder exactly
// 24 hours before, unless it was made with Yossi's own phone and owner
// blocking is turned on in settings (kept off for the first test booking).
export async function bookAppointment(data: BookingInput): Promise<BookingResult> {
  const { date, time } = data;
  if (!date || !time || !data.name || !data.phone) {
    throw new Error("INVALID_INPUT");
  }
  const durationMinutes = data.durationMinutes || 60;
  const [h, m] = time.split(':').map(Number);
  const startMin = h * 60 + m;
  const { y, m: month, d, dayOfWeek } = parseDateString(date);
  if (!data.bypassLeadTime && isWithinMinLeadTime(y, month, d, startMin)) throw new Error("TOO_SOON");

  const db = getAdminDb();
  const settings = await getPublicSettings();
  // Service name is resolved from server settings, never from the client.
  const service = data.serviceId
    ? settings.services.find((s) => s.id === data.serviceId)
    : undefined;

  const phone = normalizePhone(data.phone);
  const variants = phoneVariants(phone);
  const ownerPhone = normalizePhone(settings.contact?.phone || "");
  const isOwner = Boolean(phone && ownerPhone && phone === ownerPhone);
  const smsBlocked = isOwner && settings.automation?.blockOwnerSms === true;
  const smsStatus = smsBlocked ? "blocked_owner" : "pending";

  const firstPrice = settings.services.find((s) => s.id === "first")?.price ?? 180;
  const regularPrice =
    service && service.id !== "first"
      ? service.price
      : settings.services.find((s) => s.id === "personal")?.price ?? 350;

  return db.runTransaction(async (tx) => {
    const slotRef = db.collection("slots").doc(`${date}_${time}`);
    const dayApptsSnap = await tx.get(db.collection("appointments").where("date", "==", date));
    const slotSnap = await tx.get(slotRef);
    if (slotSnap.exists) throw new Error("SLOT_TAKEN");

    // Client history by phone, in every format it may have been stored.
    let existingClientId: string | null = null;
    let hasPreviousAppointment = false;
    if (variants.length > 0) {
      const [clientSnap, historySnap] = await Promise.all([
        tx.get(db.collection("clients").where("phone", "in", variants)),
        tx.get(db.collection("appointments").where("phone", "in", variants)),
      ]);
      if (!clientSnap.empty) existingClientId = clientSnap.docs[0].id;
      hasPreviousAppointment = historySnap.docs.some(
        (doc) => doc.data().isPrivate !== true
      );
    }
    const isNewClient = !existingClientId && !hasPreviousAppointment;
    const price = isNewClient ? firstPrice : regularPrice;

    // Re-check the buffer against same-day appointments inside the
    // transaction itself — relying on the client's last-loaded availability
    // list isn't enough, since it can be stale by the time this write happens.
    const { blockedMinutes, occupiedMinutes } = buildBlockedMinutes(
      dayApptsSnap.docs.map((doc) => doc.data() as { time?: string; durationMinutes?: number }),
      settings
    );
    addBlockedWindows(blockedMinutes, occupiedMinutes, settings, dayOfWeek);
    const candidateBuffer = bufferForDuration(durationMinutes, settings);
    if (!isSlotFree(startMin, durationMinutes, candidateBuffer, blockedMinutes, occupiedMinutes)) {
      throw new Error("SLOT_TAKEN");
    }

    let clientId = existingClientId;
    if (!clientId && phone) {
      const clientRef = db.collection("clients").doc();
      tx.set(clientRef, {
        name: data.name,
        phone,
        email: data.email || "",
        createdAt: FieldValue.serverTimestamp(),
      });
      clientId = clientRef.id;
    }

    const apptRef = db.collection("appointments").doc();
    tx.set(slotRef, { apptId: apptRef.id, date, time, createdAt: FieldValue.serverTimestamp() });
    tx.set(apptRef, {
      name: data.name,
      phone: phone || data.phone,
      email: data.email || "",
      topic: data.topic || "",
      date,
      time,
      durationMinutes: service?.durationMinutes ?? data.durationMinutes ?? 60,
      serviceId: service?.id ?? "",
      serviceName: service?.name ?? "",
      language: data.language === "en" ? "en" : "he",
      price,
      isNewClient,
      clientId,
      paymentStatus: "unpaid",
      smsConfirmationStatus: smsStatus,
      smsReminderStatus: smsStatus,
      isPrivate: false,
      createdAt: FieldValue.serverTimestamp(),
    });
    return { id: apptRef.id, price, isNewClient, smsConfirmationStatus: smsStatus };
  });
}
