"use client";

import { useEffect, useSyncExternalStore } from "react";
import { asBookingLanguage, preferredBookingLanguage, type BookingLanguage } from "@/lib/booking-language";

const LANGUAGE_KEY = "heartcompass-booking-language";
const CHANGE_EVENT = "heartcompass-booking-language-change";

let sessionLanguage: BookingLanguage | undefined;

function readLanguage(): BookingLanguage {
  const explicit = asBookingLanguage(new URLSearchParams(window.location.search).get("lang"));
  if (explicit) return explicit;
  if (sessionLanguage) return sessionLanguage;
  try {
    const saved = asBookingLanguage(localStorage.getItem(LANGUAGE_KEY));
    if (saved) return saved;
  } catch {
    // The language still works when browser storage is blocked.
  }
  return preferredBookingLanguage(navigator.languages?.length ? navigator.languages : [navigator.language]);
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  window.addEventListener("popstate", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
    window.removeEventListener("popstate", onChange);
  };
}

function changeLanguage(language: BookingLanguage) {
  sessionLanguage = language;
  try {
    localStorage.setItem(LANGUAGE_KEY, language);
  } catch {}
  document.cookie = `${LANGUAGE_KEY}=${language}; Path=/; Max-Age=31536000; SameSite=Lax`;
  // Existing links and the route stay unchanged. If an optional explicit
  // language was supplied, respect the visitor's new choice on reload.
  const url = new URL(window.location.href);
  if (url.searchParams.has("lang")) {
    url.searchParams.set("lang", language);
    window.history.replaceState(window.history.state, "", url);
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function useBookingLanguage(initialLanguage: BookingLanguage = "he", page: "booking" | "cancel" = "booking") {
  const language = useSyncExternalStore(subscribe, readLanguage, () => initialLanguage);
  useEffect(() => {
    const html = document.documentElement;
    const previousLanguage = html.lang;
    const previousDirection = html.dir;
    const previousTitle = document.title;
    html.lang = language;
    html.dir = language === "he" ? "rtl" : "ltr";
    document.title = page === "booking"
      ? (language === "he" ? "יומן פגישות - מצפן הלב" : "Book a consultation - HeartCompass")
      : (language === "he" ? "ביטול פגישה - מצפן הלב" : "Cancel your appointment - HeartCompass");
    return () => {
      html.lang = previousLanguage;
      html.dir = previousDirection;
      document.title = previousTitle;
    };
  }, [language, page]);
  return language;
}

export function LanguageSwitcher({ language }: { language: BookingLanguage }) {
  return (
    <div dir="ltr" className="inline-flex items-center rounded-full border border-primary/20 bg-white p-1 text-sm font-bold shadow-sm" role="group" aria-label={language === "he" ? "בחירת שפה" : "Choose language"}>
      {(["he", "en"] as const).map((choice) => (
        <button type="button" key={choice} lang={choice} aria-pressed={choice === language}
          onClick={() => changeLanguage(choice)}
          className={`rounded-full px-3 py-1.5 transition-colors ${choice === language ? "bg-primary text-white" : "text-primary hover:bg-primary/5"}`}>
          {choice === "he" ? "עברית" : "English"}
        </button>
      ))}
    </div>
  );
}
