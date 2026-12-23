export type BookingLanguage = "he" | "en";

export function asBookingLanguage(value: unknown): BookingLanguage | undefined {
  return value === "he" || value === "en" ? value : undefined;
}

export function preferredBookingLanguage(languages: readonly string[]): BookingLanguage {
  for (const value of languages) {
    const base = value.toLowerCase().split("-")[0];
    if (base === "he" || base === "iw") return "he";
    if (base === "en") return "en";
  }
  return languages.length ? "en" : "he";
}

const englishServiceNames: Record<string, string> = {
  "first": "First session: getting to know you and mapping your needs",
  "personal": "Emotional coaching for personal growth",
  "youth": "Emotional coaching for teens",
  "couples": "Couples emotional coaching",
  "parents": "Parent guidance",
};
const originalServiceNames: Record<string, string> = {
  first: "מפגש ראשון, מיפוי והיכרות",
  personal: "אימון רגשי להתפתחות אישית",
  youth: "אימון רגשי לנוער",
  couples: "אימון רגשי זוגי",
  parents: "הדרכת הורים",
};

export function serviceLabel(service: { id?: string; name: string; nameEn?: string }, language: BookingLanguage): string {
  if (language === "he") return service.name;
  if (service.nameEn?.trim()) return service.nameEn.trim();
  const originalId = service.id && originalServiceNames[service.id] === service.name
    ? service.id
    : Object.keys(originalServiceNames).find((id) => originalServiceNames[id] === service.name);
  return originalId ? englishServiceNames[originalId] : service.name;
}

export const bookingCopy = {
  he: {
    brand: "מצפן הלב",
    title: "קביעת פגישת ייעוץ",
    subtitle: "בחר/י את היום והשעה הנוחים לך לפגישה.",
    timeZone: "כל השעות לפי שעון ישראל",
    whatsappMessage: "היי יוסי, לא מצאתי שעה פנויה שמתאימה לי ביומן. אפשר לתאם פגישה בזמן אחר?",
    whatsappCta: "לא מצאת שעה מתאימה? כתוב לי בוואטסאפ",
    whatsappQuestion: "לא מצאת שעה שמתאימה לך?",
    whatsappAction: "כתוב לי בוואטסאפ",
    whatsappEnd: "ונמצא זמן אחר.",
    chooseService: "בחר את סוג הפגישה",
    minutes: "דקות",
    free: "ללא עלות",
    backServices: "חזור לבחירת שירות",
    previousMonth: "חודש קודם",
    nextMonth: "חודש הבא",
    days: ["א", "ב", "ג", "ד", "ה", "ו", "ש"],
    chooseTime: "בחר/י שעה:",
    noSlots: "אין שעות פנויות ביום זה.",
    occupied: "תפוס",
    continue: "המשך להרשמה",
    contactDetails: "פרטי התקשרות",
    back: "חזרה",
    at: "בשעה",
    duration: "אורך מפגש:",
    name: "שם מלא",
    namePlaceholder: "ישראל ישראלי",
    phone: "טלפון (לוואטסאפ)",
    phonePlaceholder: "050-1234567",
    email: "אימייל (אופציונלי)",
    topic: "מה הנושא המרכזי עליו נדבר?",
    topicPlaceholder: "קצת רקע על מה שתרצה/י להעלות בפגישה...",
    book: "אישור וקביעת פגישה",
    booked: "הפגישה נקבעה בהצלחה!",
    bookedFor: "קבענו ל-",
    cancellationPolicy: "אפשר לבטל או לשנות מועד ללא עלות עד 24 שעות לפני המפגש. ביטול מאוחר יותר יחויב במחיר המפגש המלא.",
    smsNotice: "אישור הפגישה יישלח ב-SMS למספר שהזנת, ותזכורת תישלח 24 שעות לפני המפגש.",
    cost: "עלות המפגש:",
    payment: "התשלום לפני המפגש, בביט או בפייבוקס.",
    bit: "תשלום בביט",
    paybox: "תשלום בפייבוקס",
    googleCalendar: "הוסף ליומן גוגל",
    restart: "חזור להתחלה",
    eventTitle: "פגישה - מצפן הלב",
    eventType: "סוג:",
    eventTopic: "נושא:",
    slotTaken: "השעה הזו נתפסה זה עתה. בחר/י שעה אחרת.",
    tooSoon: "יש לקבוע פגישה לפחות 24 שעות מראש. בחר/י שעה מאוחרת יותר.",
    bookingError: "אירעה שגיאה בקביעת הפגישה. נסה שוב או פנה אלינו.",
    loadingError: "לא הצלחנו לטעון את היומן כרגע. אפשר לנסות שוב.",
    retry: "נסו שוב",
    cancelNotFound: "הפגישה לא נמצאה. ייתכן שהיא כבר בוטלה.",
    cancelLoadError: "אירעה שגיאה בטעינת הנתונים.",
    cancelError: "שגיאה בביטול הפגישה. אנא צור קשר.",
    oops: "אופס!",
    home: "חזרה לעמוד הבית",
    canceled: "הפגישה בוטלה",
    canceledMessage: "ביטלנו את הפגישה שלך בהצלחה והשעה התפנתה ביומן.",
    newBooking: "לקביעת פגישה חדשה",
    cancelTitle: "ביטול פגישה",
    hello: "שלום",
    cancelQuestion: "האם אתה בטוח שברצונך לבטל את הפגישה הבאה?",
    consultation: "פגישת ייעוץ",
    yesCancel: "כן, בטל את הפגישה",
    keepBooking: "לא, השאר את הפגישה",
  },
  en: {
    brand: "HeartCompass",
    title: "Book a consultation",
    subtitle: "Choose a day and time that work for you.",
    timeZone: "All times are in Israel time",
    whatsappMessage: "Hi Yossi, I couldn't find a suitable appointment time on your calendar. Could we arrange another time?",
    whatsappCta: "Can't find a suitable time? Message me on WhatsApp",
    whatsappQuestion: "Can't find a suitable time?",
    whatsappAction: "Message me on WhatsApp",
    whatsappEnd: "and we'll find another time.",
    chooseService: "Choose your session",
    minutes: "minutes",
    free: "Free",
    backServices: "Back to session selection",
    previousMonth: "Previous month",
    nextMonth: "Next month",
    days: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    chooseTime: "Choose a time:",
    noSlots: "No available times on this day.",
    occupied: "Unavailable",
    continue: "Continue to your details",
    contactDetails: "Contact details",
    back: "Back",
    at: "at",
    duration: "Session length:",
    name: "Full name",
    namePlaceholder: "Alex Smith",
    phone: "Phone number (WhatsApp)",
    phonePlaceholder: "050-1234567",
    email: "Email (optional)",
    topic: "What would you like to focus on?",
    topicPlaceholder: "A little background on what you'd like to discuss...",
    book: "Confirm and book appointment",
    booked: "Your appointment is confirmed!",
    bookedFor: "Your appointment is on ",
    cancellationPolicy: "You can cancel or reschedule at no cost up to 24 hours before the session. Later cancellations will be charged the full session fee.",
    smsNotice: "A confirmation SMS will be sent to the number you provided, followed by a reminder 24 hours before your session.",
    cost: "Session fee:",
    payment: "Payment is due before the session, via Bit or PayBox.",
    bit: "Pay with Bit",
    paybox: "Pay with PayBox",
    googleCalendar: "Add to Google Calendar",
    restart: "Return to start",
    eventTitle: "Session - HeartCompass",
    eventType: "Session:",
    eventTopic: "Topic:",
    slotTaken: "This time has just been taken. Please choose another time.",
    tooSoon: "Appointments must be booked at least 24 hours in advance. Please choose a later time.",
    bookingError: "We couldn't book your appointment. Please try again or contact us.",
    loadingError: "We couldn't load the calendar right now. Please try again.",
    retry: "Try again",
    cancelNotFound: "We couldn't find this appointment. It may already have been canceled.",
    cancelLoadError: "We couldn't load the appointment details.",
    cancelError: "We couldn't cancel the appointment. Please contact us.",
    oops: "Something went wrong",
    home: "Back to home",
    canceled: "Your appointment has been canceled",
    canceledMessage: "Your appointment has been canceled and the time is available again.",
    newBooking: "Book a new appointment",
    cancelTitle: "Cancel your appointment",
    hello: "Hello",
    cancelQuestion: "Are you sure you want to cancel the following appointment?",
    consultation: "Consultation",
    yesCancel: "Yes, cancel appointment",
    keepBooking: "No, keep my appointment",
  },
};

export function amountLabel(price: number, language: BookingLanguage): string {
  return language === "he" ? `${price} ₪` : `₪${price}`;
}
