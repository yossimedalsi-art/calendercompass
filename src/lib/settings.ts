import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "./firebase";

export interface Service {
  id: string;
  name: string;
  nameEn?: string;
  durationMinutes: number;
  price: number;
  bufferMinutes?: number;
  originalPrice?: number; // set this higher than `price` to show a "promo" strikethrough price
}

export interface BlockedWindow {
  start: string; // HH:mm
  end: string;   // HH:mm
}

export interface DaySchedule {
  active: boolean;
  start: string; // HH:mm
  end: string;   // HH:mm
  // Recurring windows shown to visitors as occupied (תפוס), not closed.
  blocked?: BlockedWindow[];
}

export interface ContactInfo {
  phone?: string;
  email?: string;
  address?: string;
}

export interface PaymentInfo {
  bitLink?: string;
  payboxLink?: string;
}

export interface AutomationInfo {
  // When true, bookings made with Yossi's own contact phone get no SMS.
  // Leave false for the first external test booking, then turn on.
  blockOwnerSms?: boolean;
}

export interface SystemSettings {
  services: Service[];
  schedule: Record<number, DaySchedule>; // 0 = Sunday, 1 = Monday, etc.
  contact?: ContactInfo;
  payment?: PaymentInfo;
  automation?: AutomationInfo;
}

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
    5: { active: false, start: "09:00", end: "12:00" }, // Shabbat
    6: { active: false, start: "09:00", end: "12:00" }  // Shabbat
  }
};

export async function getSettings(): Promise<SystemSettings> {
  try {
    const docRef = doc(db, "config", "settings");
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      return docSnap.data() as SystemSettings;
    }
    // If no settings exist, create defaults
    await setDoc(docRef, DEFAULT_SETTINGS);
    return DEFAULT_SETTINGS;
  } catch (error) {
    console.error("Error fetching settings:", error);
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(settings: SystemSettings): Promise<void> {
  try {
    const docRef = doc(db, "config", "settings");
    await setDoc(docRef, settings);
  } catch (error) {
    console.error("Error saving settings:", error);
    throw new Error("Failed to save settings");
  }
}
