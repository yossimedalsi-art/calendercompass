"use client";

import React, { useEffect, useState } from "react";
import { Loader2, AlertTriangle, CheckCircle2 } from "lucide-react";
import { format, parseISO } from "date-fns";
import { he, enGB } from "date-fns/locale";
import { bookingCopy, serviceLabel } from "@/lib/booking-language";
import { LanguageSwitcher, useBookingLanguage } from "@/components/BookingLanguage";
import Link from "next/link";

interface AppointmentView {
  id: string;
  name: string;
  date: string;
  time: string;
  topic: string;
}

export default function CancelAppointmentPage({ params }: { params: Promise<{ id: string }> }) {
  const language = useBookingLanguage("he", "cancel");
  const t = bookingCopy[language];
  const direction = language === "he" ? "rtl" : "ltr";
  const locale = language === "he" ? he : enGB;
  const datePattern = language === "he" ? "EEEE, d בMMMM yyyy" : "EEEE, d MMMM yyyy";
  const [id, setId] = useState<string | null>(null);
  const [appointment, setAppointment] = useState<AppointmentView | null>(null);
  const [loading, setLoading] = useState(true);
  const [canceling, setCanceling] = useState(false);
  const [canceled, setCanceled] = useState(false);
  const [error, setError] = useState<"notFound" | "loadError" | null>(null);

  useEffect(() => {
    const fetchAppointment = async () => {
      try {
        const { id: appointmentId } = await params;
        setId(appointmentId);
        const res = await fetch(`/api/cancel/${appointmentId}`);
        if (!res.ok) {
          setError(res.status === 404 ? "notFound" : "loadError");
          return;
        }
        const data = await res.json();
        setAppointment(data);
      } catch {
        setError("loadError");
      } finally {
        setLoading(false);
      }
    };

    fetchAppointment();
  }, [params]);

  const handleCancel = async () => {
    if (!id) return;
    setCanceling(true);
    try {
      const res = await fetch(`/api/cancel/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to cancel");
      setCanceled(true);
    } catch {
      alert(t.cancelError);
    } finally {
      setCanceling(false);
    }
  };

  if (loading) {
    return (
      <div lang={language} dir={direction} className="min-h-screen bg-background flex justify-center items-center">
        <Loader2 className="w-10 h-10 animate-spin text-primary/50" />
      </div>
    );
  }

  if (error) {
    return (
      <div lang={language} dir={direction} className="min-h-screen bg-background flex flex-col justify-center items-center p-4">
        <div className="bg-white p-8 rounded-3xl shadow-lg border border-red-100 text-center max-w-md w-full">
          <div className="mb-6"><LanguageSwitcher language={language} /></div>
          <AlertTriangle className="w-12 h-12 text-red-500 mx-auto mb-4" />
          <h1 className="text-xl font-bold text-primary mb-2">{t.oops}</h1>
          <p className="text-primary/70 mb-6">{error === "notFound" ? t.cancelNotFound : t.cancelLoadError}</p>
          <Link href="/" className="inline-block px-6 py-3 bg-primary/10 text-primary font-bold rounded-xl hover:bg-primary/20 transition-colors">
            {t.home}
          </Link>
        </div>
      </div>
    );
  }

  if (canceled) {
    return (
      <div lang={language} dir={direction} className="min-h-screen bg-background flex flex-col justify-center items-center p-4">
        <div className="bg-white p-8 rounded-3xl shadow-lg border border-green-100 text-center max-w-md w-full animate-in zoom-in duration-300">
          <div className="mb-6"><LanguageSwitcher language={language} /></div>
          <CheckCircle2 className="w-16 h-16 text-green-500 mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-primary font-display mb-2">{t.canceled}</h1>
          <p className="text-primary/70 mb-6">{t.canceledMessage}</p>
          <Link href="/" className="inline-block px-6 py-3 bg-primary text-white font-bold rounded-xl hover:bg-primary/90 transition-colors w-full">
            {t.newBooking}
          </Link>
        </div>
      </div>
    );
  }

  if (!appointment) return null;

  return (
    <div lang={language} dir={direction} className="min-h-screen bg-background flex flex-col justify-center items-center p-4">
      <div className="bg-white p-8 rounded-3xl shadow-lg border border-primary/10 text-center max-w-md w-full">
        <div className="mb-6"><LanguageSwitcher language={language} /></div>
        <h1 className="text-2xl font-bold text-primary font-display mb-6">{t.cancelTitle}</h1>

        <div className="bg-red-50 p-6 rounded-2xl mb-8 border border-red-100">
          <p className="font-bold text-primary mb-1">{t.hello} {appointment.name},</p>
          <p className="text-sm text-primary/70 mb-4">{t.cancelQuestion}</p>
          
          <div className="bg-white p-4 rounded-xl text-start">
            <p className="font-bold text-primary">{appointment.topic ? serviceLabel({ name: appointment.topic.split("|")[0].trim() }, language) : t.consultation}</p>
            <p className="text-sm text-primary/70 mt-1">
              {format(parseISO(appointment.date), datePattern, { locale })} {t.at} {appointment.time}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <button 
            onClick={handleCancel} 
            disabled={canceling}
            className="w-full py-4 bg-red-500 text-white font-bold rounded-xl shadow-lg hover:bg-red-600 transition-all flex justify-center items-center disabled:opacity-70"
          >
            {canceling ? <Loader2 className="w-5 h-5 animate-spin" /> : t.yesCancel}
          </button>
          
          <Link href="/" className="w-full py-4 bg-primary/5 text-primary font-bold rounded-xl hover:bg-primary/10 transition-colors block">
            {t.keepBooking}
          </Link>
        </div>
      </div>
    </div>
  );
}
