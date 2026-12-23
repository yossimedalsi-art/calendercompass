import { cookies, headers } from "next/headers";
import BookingPage from "@/components/BookingPage";
import { getPublicSettings } from "@/lib/booking-core";
import { asBookingLanguage, preferredBookingLanguage } from "@/lib/booking-language";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ lang?: string | string[] }> }) {
  const [settings, query, cookieStore, headerStore] = await Promise.all([getPublicSettings(), searchParams, cookies(), headers()]);
  const initialLanguage = asBookingLanguage(query.lang) ??
    asBookingLanguage(cookieStore.get("heartcompass-booking-language")?.value) ??
    preferredBookingLanguage((headerStore.get("accept-language") || "").split(",").filter(Boolean).map((value) => value.split(";")[0].trim()));
  return <BookingPage contact={settings.contact} initialLanguage={initialLanguage} />;
}
