"use client";

import React, { useState, useEffect } from "react";
import { format, addMonths, subMonths, startOfMonth, endOfMonth, eachDayOfInterval, isSameDay, getDay } from "date-fns";
import { he, enGB } from "date-fns/locale";
import { ChevronRight, ChevronLeft, Calendar as CalendarIcon, Clock, Loader2, CalendarPlus, CheckCircle2 } from "lucide-react";
import { isShabbatOrHoliday } from "@/lib/hebcal";
import type { SystemSettings, Service } from "@/lib/settings";
import { getGoogleCalendarLink } from "@/lib/calendarLink";
import { bookingCopy, amountLabel, serviceLabel, type BookingLanguage } from "@/lib/booking-language";

type Step = "services" | "calendar" | "details" | "success";

// Keep the calendar dates consistent for visitors outside Israel.
function israelToday(): Date {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return new Date(get("year"), get("month") - 1, get("day"));
}

export default function CalendarBooking({ language = "he" }: { language?: BookingLanguage }) {
  const t = bookingCopy[language];
  const locale = language === "he" ? he : enGB;
  const datePattern = language === "he" ? "d בMMMM yyyy" : "d MMMM yyyy";
  const shortDatePattern = language === "he" ? "d בMMMM" : "d MMMM";
  const PrevChevron = language === "he" ? ChevronRight : ChevronLeft;
  const NextChevron = language === "he" ? ChevronLeft : ChevronRight;
  const [step, setStep] = useState<Step>("services");
  
  // Data State
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [loadingSettings, setLoadingSettings] = useState(true);
  
  // Selections
  const [selectedService, setSelectedService] = useState<Service | null>(null);
  const [currentDate, setCurrentDate] = useState(israelToday);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  
  const [daySlots, setDaySlots] = useState<{ time: string; available: boolean }[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Form state
  const [formData, setFormData] = useState({ name: "", phone: "", email: "", topic: "" });
  // Price actually charged, decided server-side by client history:
  // first-time phone 180, returning client 350.
  const [bookedPrice, setBookedPrice] = useState<number | null>(null);
  const [smsQueued, setSmsQueued] = useState(false);

  // Local (Asia/Jerusalem) date string — avoids the toISOString() UTC day-shift bug.
  const toDateStr = (d: Date) => format(d, "yyyy-MM-dd");

  const today = israelToday();
  const monthStart = startOfMonth(currentDate);
  const monthEnd = endOfMonth(currentDate);
  const startDay = getDay(monthStart);
  const daysInMonth = eachDayOfInterval({ start: monthStart, end: monthEnd });

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => { if (!r.ok) throw new Error("Settings unavailable"); return r.json(); })
      .then((data: SystemSettings) => {
        setSettings(data);
        setLoadingSettings(false);
        // If only one service exists, auto-select it and skip to calendar
        if (data.services && data.services.length === 1) {
          setSelectedService(data.services[0]);
          setStep("calendar");
        }
      })
      .catch(() => setLoadingSettings(false));
  }, []);

  useEffect(() => {
    if (selectedDate && selectedService) {
      let active = true;
      fetch(`/api/availability?date=${toDateStr(selectedDate)}&duration=${selectedService.durationMinutes}`)
        .then((r) => { if (!r.ok) throw new Error("Availability unavailable"); return r.json(); })
        .then((d) => {
          if (!active) return;
          setDaySlots(Array.isArray(d.allSlots) ? d.allSlots : (Array.isArray(d.slots) ? d.slots.map((time: string) => ({ time, available: true })) : []));
          setLoadingSlots(false);
        })
        .catch(() => {
          if (!active) return;
          setDaySlots([]);
          setLoadingSlots(false);
        });
      return () => { active = false; };
    }
  }, [selectedDate, selectedService]);

  const prevMonth = () => setCurrentDate(subMonths(currentDate, 1));
  const nextMonth = () => setCurrentDate(addMonths(currentDate, 1));

  // WhatsApp fallback for visitors who cannot find a suitable time.
  // Uses the public contact phone from settings; hidden when not set.
  const whatsappLink = (() => {
    const raw = settings?.contact?.phone?.replace(/\D/g, "") || "";
    if (!raw) return null;
    const intl = raw.startsWith("972") ? raw : raw.startsWith("0") ? `972${raw.slice(1)}` : raw;
    const text = encodeURIComponent(t.whatsappMessage);
    return `https://wa.me/${intl}?text=${text}`;
  })();

  const handleBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDate || !selectedTime || !selectedService) return;
    
    setSubmitting(true);
    try {
      const payload = {
        name: formData.name,
        phone: formData.phone,
        email: formData.email,
        date: toDateStr(selectedDate),
        time: selectedTime,
        durationMinutes: selectedService.durationMinutes,
        serviceId: selectedService.id,
        language,
        topic: `${selectedService.name} | ${formData.topic}`,
      };

      const res = await fetch("/api/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok) {
        // Slot was taken between load and submit — refresh and let them re-pick.
        if (res.status === 409) {
          alert(data.code === "TOO_SOON" ? t.tooSoon : t.slotTaken);
          setSelectedTime(null);
          setStep("calendar");
          const r = await fetch(`/api/availability?date=${payload.date}&duration=${selectedService.durationMinutes}`);
          const dd = await r.json();
          setDaySlots(Array.isArray(dd.allSlots) ? dd.allSlots : []);
          return;
        }
        throw new Error(data.error || "Booking failed");
      }

      setBookedPrice(typeof data.price === "number" ? data.price : selectedService.price);
      setSmsQueued(data.smsConfirmationStatus === "pending");
      setStep("success");
    } catch (error) {
      console.error(error);
      alert(t.bookingError);
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingSettings) {
    return (
      <div className="flex justify-center items-center py-20 text-primary">
        <Loader2 className="w-10 h-10 animate-spin opacity-50" />
      </div>
    );
  }

  if (!settings) {
    return <div className="p-10 text-center text-primary"><p>{t.loadingError}</p><button type="button" className="mt-4 rounded-xl bg-primary px-6 py-3 text-white font-bold" onClick={() => window.location.reload()}>{t.retry}</button></div>;
  }

  if (step === "success") {
    const calendarLink = selectedDate && selectedTime ? getGoogleCalendarLink(
      toDateStr(selectedDate),
      selectedTime,
      t.eventTitle,
      `${t.eventType} ${selectedService ? serviceLabel(selectedService, language) : ""}\n${t.eventTopic} ${formData.topic}`,
      selectedService?.durationMinutes
    ) : "#";

    return (
      <div className="p-6 sm:p-12 text-center flex flex-col items-center animate-in fade-in zoom-in duration-500">
        <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mb-6">
          <CheckCircle2 className="w-10 h-10 text-green-600" />
        </div>
        <h2 className="text-3xl font-bold text-primary mb-2 font-display">{t.booked}</h2>
        <p className="text-primary/70 mb-8 text-lg">
          {t.bookedFor}{selectedDate && format(selectedDate, datePattern, { locale })} {t.at} {selectedTime}.
          <br/>{t.cancellationPolicy}
          {smsQueued && <><br/>{t.smsNotice}</>}
        </p>

        {(settings?.payment?.bitLink || settings?.payment?.payboxLink) && selectedService && selectedService.price > 0 && (
          <div className="mb-8 p-6 bg-primary/5 rounded-2xl w-full max-w-md">
            <p className="text-primary font-bold mb-1">{t.cost} {amountLabel(bookedPrice ?? selectedService.price, language)}</p>
            <p className="text-primary/60 text-sm mb-4">{t.payment}</p>
            <div className="flex gap-3 justify-center flex-wrap">
              {settings.payment?.bitLink && (
                <a href={settings.payment.bitLink} target="_blank" rel="noopener noreferrer" className="px-6 py-3 bg-accent text-white font-bold rounded-xl hover:opacity-90 transition-opacity">
                  {t.bit}
                </a>
              )}
              {settings.payment?.payboxLink && (
                <a href={settings.payment.payboxLink} target="_blank" rel="noopener noreferrer" className="px-6 py-3 bg-primary text-white font-bold rounded-xl hover:opacity-90 transition-opacity">
                  {t.paybox}
                </a>
              )}
            </div>
          </div>
        )}
        
        <div className="flex flex-wrap justify-center gap-4">
          <a href={calendarLink} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 px-6 py-3 bg-blue-50 text-blue-600 font-bold rounded-xl hover:bg-blue-100 transition-colors">
            <CalendarPlus className="w-5 h-5" />
            {t.googleCalendar}
          </a>
          <button onClick={() => window.location.reload()} className="px-6 py-3 bg-primary/10 text-primary font-bold rounded-xl hover:bg-primary/20 transition-colors">
            {t.restart}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col md:flex-row min-h-[500px]">
      
      {/* Services Step */}
      {step === "services" && settings && (
        <div className="p-8 flex-1 animate-in fade-in">
          <h2 className="text-2xl font-bold text-primary font-display mb-6 text-center">{t.chooseService}</h2>
          <div className="flex flex-col gap-4 max-w-md mx-auto">
            {settings.services.map((service) => (
              <button
                key={service.id}
                onClick={() => {
                  if (selectedDate && selectedService?.id !== service.id) {
                    setLoadingSlots(true);
                    setSelectedTime(null);
                  }
                  setSelectedService(service);
                  setStep("calendar");
                }}
                className="p-6 border-2 border-primary/10 rounded-2xl hover:border-accent hover:shadow-lg transition-all text-start flex justify-between items-center group bg-white"
              >
                <div>
                  <h3 className="text-lg font-bold text-primary mb-1">{serviceLabel(service, language)}</h3>
                  <div className="flex items-center gap-4 text-sm text-primary/60">
                    <span className="flex items-center gap-1"><Clock className="w-4 h-4"/> {service.durationMinutes} {t.minutes}</span>
                    {service.originalPrice && service.originalPrice > service.price ? (
                      <span className="flex items-center gap-2">
                        <span className="line-through text-primary/40">{amountLabel(service.originalPrice, language)}</span>
                        <span className="font-bold text-accent">
                          {service.price > 0 ? amountLabel(service.price, language) : t.free}
                        </span>
                      </span>
                    ) : (
                      service.price > 0 && <span className="font-bold text-accent">{amountLabel(service.price, language)}</span>
                    )}
                  </div>
                </div>
                <NextChevron className="w-6 h-6 text-primary/30 group-hover:text-accent transition-colors" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Calendar Side */}
      {(step === "calendar" || step === "details") && (
        <div className={`p-6 flex-1 ${selectedDate && step !== "calendar" ? 'hidden md:block md:border-e border-primary/10' : 'block animate-in fade-in'}`}>
          {settings?.services && settings.services.length > 1 && step === "calendar" && (
            <button onClick={() => setStep("services")} className="mb-6 text-sm text-primary/60 flex items-center gap-1 hover:text-accent transition-colors">
              <PrevChevron className="w-4 h-4" /> {t.backServices}
            </button>
          )}

          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-bold text-primary font-display flex items-center gap-2">
              <CalendarIcon className="w-5 h-5 text-accent" />
              {format(currentDate, "MMMM yyyy", { locale })}
            </h2>
            <div className="flex gap-2">
              <button onClick={prevMonth} className="p-2 rounded-full hover:bg-primary/5 transition-colors" aria-label={t.previousMonth}>
                <PrevChevron className="w-5 h-5 text-primary/70" />
              </button>
              <button onClick={nextMonth} className="p-2 rounded-full hover:bg-primary/5 transition-colors" aria-label={t.nextMonth}>
                <NextChevron className="w-5 h-5 text-primary/70" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 mb-2">
            {t.days.map((day, i) => (
              <div key={i} className="text-center text-sm font-medium text-primary/50 py-2">{day}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: startDay }).map((_, i) => <div key={`empty-${i}`} className="p-2" />)}
            {daysInMonth.map((date) => {
              const dayOfWeek = date.getDay();
              const isClosed = settings ? (!settings.schedule[dayOfWeek] || !settings.schedule[dayOfWeek].active) : false;
              
              const isSelected = selectedDate && isSameDay(date, selectedDate);
              const isPast = date < today;
              const disabled = Boolean(isPast || isShabbatOrHoliday(date) || isClosed);

              return (
                <button
                  key={date.toString()}
                  aria-label={format(date, datePattern, { locale })}
                  aria-pressed={Boolean(isSelected)}
                  onClick={() => { if (!disabled && !isSelected) { setLoadingSlots(true); setSelectedTime(null); setSelectedDate(date); } }}
                  disabled={disabled}
                  className={`
                    aspect-square rounded-full flex flex-col items-center justify-center text-sm transition-all relative
                    ${disabled ? 'text-primary/20 cursor-not-allowed bg-gray-50' : 'hover:bg-primary/5 hover:text-primary cursor-pointer'}
                    ${isSelected ? 'bg-primary text-white hover:bg-primary hover:text-white font-bold shadow-md' : 'text-foreground'}
                    ${isSameDay(date, today) && !isSelected ? 'border border-accent/50 text-accent font-bold' : ''}
                  `}
                >
                  <span>{format(date, "d")}</span>
                  {!disabled && !isSelected && <span className="w-1 h-1 bg-accent rounded-full absolute bottom-1.5 opacity-50"></span>}
                </button>
              );
            })}
          </div>

          {whatsappLink && step === "calendar" && (
            <p className="text-center text-sm text-primary/60 mt-6">
              {t.whatsappQuestion}{" "}
              <a href={whatsappLink} target="_blank" rel="noopener noreferrer" className="text-green-700 font-bold hover:underline">
                {t.whatsappAction}
              </a>{" "}
              {t.whatsappEnd}
            </p>
          )}
        </div>
      )}

      {/* Time Slots Side */}
      {selectedDate && step === "calendar" && (
        <div className="p-6 md:w-72 bg-primary/5 flex flex-col animate-in fade-in slide-in-from-left-4 duration-300">
          <h3 className="text-lg font-bold text-primary font-display mb-4">
            {format(selectedDate, `EEEE, ${shortDatePattern}`, { locale })}
          </h3>
          <p className="text-sm text-primary/70 mb-4">{t.chooseTime}</p>
          
          <div className="flex flex-col gap-2 overflow-y-auto pe-1 flex-1">
            {loadingSlots ? (
              <div className="flex justify-center items-center h-32 text-primary/50">
                <Loader2 className="w-8 h-8 animate-spin" />
              </div>
            ) : daySlots.length === 0 ? (
              <div className="text-center text-primary/60 py-8">
                {t.noSlots}
                {whatsappLink && (
                  <>
                    <br />
                    <a href={whatsappLink} target="_blank" rel="noopener noreferrer" className="inline-block mt-4 px-5 py-3 bg-green-600 text-white font-bold rounded-xl hover:bg-green-700 transition-colors">
                      {t.whatsappCta}
                    </a>
                  </>
                )}
              </div>
            ) : (
              daySlots.map(({ time, available }) => {
                // Server availability already includes Israel-time lead-time validation.
                const taken = !available;
                return (
                  <button
                    key={time}
                    onClick={() => !taken && setSelectedTime(time)}
                    disabled={taken}
                    className={`
                      py-3 px-4 rounded-xl text-center font-medium transition-all border
                      ${taken ? 'cursor-not-allowed text-primary/35 bg-primary/5 border-transparent' : ''}
                      ${selectedTime === time && !taken ? 'bg-accent border-accent text-white shadow-md' : !taken ? 'bg-white border-primary/10 text-primary hover:border-accent hover:text-accent' : ''}
                    `}
                  >
                    {time}{taken ? <span className="block text-xs font-normal">{t.occupied}</span> : ""}
                  </button>
                );
              })
            )}
          </div>

          {whatsappLink && (
            <a href={whatsappLink} target="_blank" rel="noopener noreferrer" className="mt-4 block text-center px-5 py-3 bg-green-600 text-white font-bold rounded-xl shadow hover:bg-green-700 transition-colors">
              {t.whatsappCta}
            </a>
          )}

          {selectedTime && (
            <button onClick={() => setStep("details")} className="mt-6 w-full py-4 bg-primary text-white rounded-xl font-bold shadow-lg hover:bg-primary/90 transition-all hover:scale-[1.02]">
              {t.continue}
            </button>
          )}
        </div>
      )}

      {/* Form Details Side */}
      {step === "details" && (
        <div className="p-6 flex-1 bg-primary/5 flex flex-col animate-in fade-in slide-in-from-left-4 duration-300">
          <div className="flex items-center gap-3 mb-6">
            <button onClick={() => setStep("calendar")} aria-label={t.back} className="p-2 rounded-full hover:bg-black/5 transition-colors">
              <PrevChevron className="w-5 h-5 text-primary" />
            </button>
            <h3 className="text-xl font-bold text-primary font-display">{t.contactDetails}</h3>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-primary/10 flex items-start gap-4 mb-6 shadow-sm">
             <div className="w-12 h-12 bg-accent/20 rounded-full flex items-center justify-center shrink-0">
               <Clock className="w-6 h-6 text-accent" />
             </div>
             <div>
               <p className="font-bold text-primary">{selectedService ? serviceLabel(selectedService, language) : ""}</p>
               <p className="text-sm text-primary/70">
                 {selectedDate && format(selectedDate, shortDatePattern, { locale })} {t.at} {selectedTime}
               </p>
               <p className="text-xs text-primary/50 mt-1">{t.duration} {selectedService?.durationMinutes} {t.minutes}</p>
             </div>
          </div>

          <form onSubmit={handleBooking} className="flex flex-col gap-4 flex-1">
            <div>
              <label htmlFor="booking-name" className="block text-sm font-medium text-primary mb-1">{t.name}</label>
              <input id="booking-name" type="text" required value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} className="w-full p-3 rounded-xl border border-primary/20 focus:border-accent focus:ring-1 focus:ring-accent outline-none bg-white" placeholder={t.namePlaceholder} />
            </div>
            <div>
              <label htmlFor="booking-phone" className="block text-sm font-medium text-primary mb-1">{t.phone}</label>
              <input id="booking-phone" type="tel" required value={formData.phone} onChange={e => setFormData({...formData, phone: e.target.value})} className="w-full p-3 rounded-xl border border-primary/20 focus:border-accent focus:ring-1 focus:ring-accent outline-none bg-white text-left" placeholder={t.phonePlaceholder} dir="ltr" />
            </div>
            <div>
              <label htmlFor="booking-email" className="block text-sm font-medium text-primary mb-1">{t.email}</label>
              <input id="booking-email" type="email" value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} className="w-full p-3 rounded-xl border border-primary/20 focus:border-accent focus:ring-1 focus:ring-accent outline-none bg-white text-left" placeholder="email@example.com" dir="ltr" />
            </div>
            <div className="flex-1">
              <label htmlFor="booking-topic" className="block text-sm font-medium text-primary mb-1">{t.topic}</label>
              <textarea id="booking-topic" rows={3} value={formData.topic} onChange={e => setFormData({...formData, topic: e.target.value})} className="w-full p-3 rounded-xl border border-primary/20 focus:border-accent focus:ring-1 focus:ring-accent outline-none bg-white resize-none" placeholder={t.topicPlaceholder}></textarea>
            </div>
            
            <button type="submit" disabled={submitting} className="mt-auto flex justify-center items-center w-full py-4 bg-primary text-white rounded-xl font-bold shadow-lg hover:bg-primary/90 transition-all hover:scale-[1.02] disabled:opacity-70 disabled:hover:scale-100">
              {submitting ? <Loader2 className="w-6 h-6 animate-spin" /> : t.book}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
