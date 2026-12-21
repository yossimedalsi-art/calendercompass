import Image from "next/image";
import { MessageCircle, Mail, MapPin } from "lucide-react";
import CalendarBooking from "@/components/CalendarBooking";
import { getPublicSettings } from "@/lib/booking-core";

export const dynamic = "force-dynamic";

export default async function Home() {
  const settings = await getPublicSettings();
  const contact = settings.contact;
  const hasContact = contact && (contact.phone || contact.email || contact.address);

  return (
    <div className="flex flex-col flex-1 items-center bg-background font-sans min-h-screen py-10 px-4 md:px-0">
      <header className="mb-8 flex flex-col items-center">
        <div className="flex items-center gap-2 mb-3">
          <Image src="/logo.webp" alt="מצפן הלב" width={48} height={48} className="rounded-full" />
          <span className="text-2xl font-display font-black text-primary">מצפן הלב</span>
        </div>
        <h1 className="text-3xl md:text-4xl font-display font-black text-primary mb-2">
          קביעת פגישת ייעוץ
        </h1>
        <p className="text-foreground/70 font-body text-center max-w-md">
          בחר/י את היום והשעה הנוחים לך לפגישה.
        </p>
      </header>

      <main className="w-full max-w-3xl bg-white rounded-3xl shadow-xl border border-primary/10 overflow-hidden">
        <CalendarBooking />
      </main>

      {hasContact && (
        <footer className="mt-8 flex flex-wrap items-center justify-center gap-6 text-sm text-primary/70">
          {contact?.phone && (
            <a
              href={`https://wa.me/${contact.phone.replace(/\D/g, "").replace(/^0/, "972")}?text=${encodeURIComponent("היי יוסי, לא מצאתי שעה פנויה שמתאימה לי ביומן. אפשר לתאם פגישה בזמן אחר?")}`}
              target="_blank" rel="noopener noreferrer"
              className="flex items-center gap-2 px-6 py-3 bg-green-600 text-white font-bold rounded-full shadow-md hover:bg-green-700 hover:shadow-lg transition-all"
            >
              <MessageCircle className="w-5 h-5" />
              לא מצאת שעה מתאימה? כתוב לי בוואטסאפ
              <span dir="ltr" className="font-normal opacity-90">{contact.phone}</span>
            </a>
          )}
          {contact?.email && (
            <a href={`mailto:${contact.email}`} className="flex items-center gap-2 hover:text-primary" dir="ltr">
              <Mail className="w-4 h-4" /> {contact.email}
            </a>
          )}
          {contact?.address && (
            <span className="flex items-center gap-2">
              <MapPin className="w-4 h-4" /> {contact.address}
            </span>
          )}
        </footer>
      )}
    </div>
  );
}
