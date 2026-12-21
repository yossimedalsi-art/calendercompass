"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import { format, parseISO } from "date-fns";
import { he } from "date-fns/locale";
import { Loader2, Trash2, Plus, Calendar as CalendarIcon, User, LogOut, Users, BookOpen, X, Settings as SettingsIcon, Save, ArrowUp, ArrowDown } from "lucide-react";
import type { SystemSettings } from "@/lib/settings";
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, type User as FirebaseUser } from "firebase/auth";
import { getClientAuth } from "@/lib/firebase";

type Tab = "calendar" | "clients" | "settings";

const DAYS_HE = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];

export default function AdminDashboard() {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState("");
  const [activeTab, setActiveTab] = useState<Tab>("calendar");
  
  // Data state
  const [appointments, setAppointments] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [loading, setLoading] = useState(true);
  
  // Modals state
  const [showAddEvent, setShowAddEvent] = useState(false);
  const [showBookClient, setShowBookClient] = useState(false);
  const [bookClient, setBookClient] = useState({ clientId: "", name: "", phone: "", date: "", time: "", serviceId: "" });
  const [bookSlots, setBookSlots] = useState<{ time: string; available: boolean }[]>([]);
  const [bookSlotsLoading, setBookSlotsLoading] = useState(false);
  const [newEvent, setNewEvent] = useState({ date: "", time: "", title: "" });
  
  const [showNoteModal, setShowNoteModal] = useState(false);
  const [currentAppointment, setCurrentAppointment] = useState<any>(null);
  const [noteText, setNoteText] = useState("");

  const [showAddClient, setShowAddClient] = useState(false);
  const [newClient, setNewClient] = useState({ name: "", phone: "", email: "" });

  // Google sign-in via Firebase Auth. The server verifies the ID token
  // and the email allowlist on every /api/admin call.
  const login = async () => {
    setAuthError("");
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      await signInWithPopup(getClientAuth(), provider);
    } catch (error) {
      console.error("Google sign-in failed:", error);
      setAuthError("הכניסה עם Google נכשלה. נסה שוב.");
    }
  };

  const logout = async () => {
    await signOut(getClientAuth()).catch(() => {});
    setAppointments([]);
    setClients([]);
    setSettings(null);
  };

  // Every admin API call carries a fresh Firebase ID token. getIdToken()
  // refreshes automatically when expired; on 401 we force one refresh.
  const adminFetch = async (input: string, init: RequestInit = {}): Promise<Response> => {
    const current = getClientAuth().currentUser;
    if (!current) return new Response(null, { status: 401 });
    const send = async (forceRefresh: boolean) => {
      const token = await current.getIdToken(forceRefresh);
      return fetch(input, {
        ...init,
        headers: { ...(init.headers || {}), Authorization: `Bearer ${token}` },
      });
    };
    const res = await send(false);
    return res.status === 401 ? send(true) : res;
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(getClientAuth(), (current) => {
      setUser(current);
      setAuthLoading(false);
      if (current) {
        fetchData();
      } else {
        setLoading(false);
      }
    });
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await adminFetch("/api/admin", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (res.status === 403) {
        setAuthError("החשבון הזה לא מורשה לניהול. היכנס עם חשבון Google של יוסי.");
        return;
      }
      if (!res.ok) throw new Error(data.error || "Failed to load admin data");
      setAuthError("");
      setAppointments(Array.isArray(data.appointments) ? data.appointments : []);
      setClients(Array.isArray(data.clients) ? data.clients : []);
      setSettings(data.settings);
    } catch (error) {
      console.error("Error fetching data:", error);
    } finally {
      setLoading(false);
    }
  };

  // --- Handlers ---
  const handleDeleteApt = async (id: string) => {
    if (confirm("האם אתה בטוח שברצונך למחוק פגישה/חסימה זו?")) {
      const res = await adminFetch(`/api/admin?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!res.ok) {
        alert("שגיאה במחיקת הפגישה");
        return;
      }
      fetchData();
    }
  };

  const handleAddPrivateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEvent.date || !newEvent.time || !newEvent.title) return;
    const res = await adminFetch("/api/admin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "private-event", ...newEvent }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      alert(data.error || "שגיאה בהוספת האירוע");
      return;
    }
    setShowAddEvent(false);
    setNewEvent({ date: "", time: "", title: "" });
    fetchData();
  };

  const loadBookSlots = async (date: string) => {
    if (!date) { setBookSlots([]); return; }
    setBookSlotsLoading(true);
    try {
      const res = await fetch(`/api/availability?date=${date}&duration=60`);
      const data = await res.json();
      setBookSlots(Array.isArray(data.allSlots) ? data.allSlots : []);
    } catch { setBookSlots([]); }
    setBookSlotsLoading(false);
  };

  const handleBookClient = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosen = clients.find((c: any) => c.id === bookClient.clientId);
    const name = chosen ? chosen.name : bookClient.name;
    const phone = chosen ? chosen.phone : bookClient.phone;
    if (!name || !phone || !bookClient.date || !bookClient.time) return;
    const res = await adminFetch("/api/admin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "book-client", name, phone, date: bookClient.date, time: bookClient.time, serviceId: bookClient.serviceId || undefined }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      alert(data.error || "שגיאה בקביעת הפגישה");
      return;
    }
    setShowBookClient(false);
    setBookClient({ clientId: "", name: "", phone: "", date: "", time: "", serviceId: "" });
    fetchData();
  };

  const handleSaveNote = async () => {
    if (!currentAppointment) return;
    const res = await adminFetch("/api/admin", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "note", id: currentAppointment.id, notes: noteText }),
    });
    if (!res.ok) {
      alert("שגיאה בשמירת התקציר");
      return;
    }
    setShowNoteModal(false);
    fetchData();
  };

  const handleMarkSmsSent = async (id: string, field: "confirmation" | "reminder") => {
    const res = await adminFetch("/api/admin", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "sms-status", id, field, status: "sent" }),
    });
    if (!res.ok) { alert("שגיאה בסימון ה-SMS"); return; }
    fetchData();
  };

  const handleTogglePaid = async (apt: any) => {
    const res = await adminFetch("/api/admin", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "payment-status", id: apt.id, status: apt.paymentStatus === "paid" ? "unpaid" : "paid" }),
    });
    if (!res.ok) { alert("שגיאה בעדכון התשלום"); return; }
    fetchData();
  };

  const smsLabel = (status?: string) =>
    status === "sent" ? "נשלח" :
    status === "pending" ? "ממתין לשליחה" :
    status === "blocked_owner" ? "חסום למספר של יוסי" :
    status === "failed" ? "נכשל" : "לא הוגדר";

  const handleAddClient = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await adminFetch("/api/admin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "client",
        name: newClient.name,
        phone: newClient.phone,
        email: newClient.email,
      }),
    });
    if (!res.ok) {
      alert("שגיאה בהוספת לקוח");
      return;
    }
    setShowAddClient(false);
    setNewClient({ name: "", phone: "", email: "" });
    fetchData();
  };

  const handleSaveSettings = async () => {
    if (!settings) return;
    try {
      const res = await adminFetch("/api/admin", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "settings", settings }),
      });
      if (!res.ok) throw new Error("Failed to save settings");
      alert("ההגדרות נשמרו בהצלחה!");
    } catch (error) {
      alert("שגיאה בשמירת הגדרות");
    }
  };

  // --- Render Login ---
  if (authLoading) {
    return (
      <div className="min-h-screen bg-primary/5 flex items-center justify-center p-4">
        <Loader2 className="w-12 h-12 animate-spin text-primary/30" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-primary/5 flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-2xl shadow-lg w-full max-w-md flex flex-col gap-6">
          <div className="text-center">
            <div className="w-16 h-16 bg-primary text-accent rounded-full flex items-center justify-center mx-auto mb-4">
              <User className="w-8 h-8" />
            </div>
            <h1 className="text-2xl font-bold text-primary font-display">כניסת מנהל</h1>
            <p className="text-primary/60 text-sm mt-2">הכניסה עם חשבון Google של יוסי בלבד</p>
          </div>
          {authError && <p className="text-red-600 text-sm text-center">{authError}</p>}
          <button onClick={login} className="w-full py-4 bg-primary text-white rounded-xl font-bold hover:bg-primary/90 transition-all">
            כניסה עם Google
          </button>
        </div>
      </div>
    );
  }

  // --- Render Dashboard ---
  return (
    <div className="min-h-screen bg-gray-50 flex flex-col md:flex-row">
      
      {/* Sidebar */}
      <div className="w-full md:w-64 bg-primary text-white p-6 flex flex-col shrink-0">
        <div className="mb-8 mt-4 flex flex-col items-center md:items-end text-center md:text-right">
          <div className="flex items-center gap-2 mb-1">
            <Image src="/logo.webp" alt="מצפן הלב" width={32} height={32} className="rounded-full" />
            <h1 className="text-2xl font-bold font-display text-accent">מצפן הלב</h1>
          </div>
          <p className="text-white/60 text-sm">מערכת ניהול V2</p>
        </div>

        <div className="flex flex-col gap-2 flex-1">
          <button 
            onClick={() => setActiveTab("calendar")}
            className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-colors ${activeTab === 'calendar' ? 'bg-white/20 font-bold' : 'hover:bg-white/10'}`}
          >
            <CalendarIcon className="w-5 h-5" /> יומן פגישות
          </button>
          <button 
            onClick={() => setActiveTab("clients")}
            className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-colors ${activeTab === 'clients' ? 'bg-white/20 font-bold' : 'hover:bg-white/10'}`}
          >
            <Users className="w-5 h-5" /> ניהול לקוחות
          </button>
          <button 
            onClick={() => setActiveTab("settings")}
            className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-colors ${activeTab === 'settings' ? 'bg-white/20 font-bold' : 'hover:bg-white/10'}`}
          >
            <SettingsIcon className="w-5 h-5" /> הגדרות מערכת
          </button>
        </div>

        <p className="mt-auto px-4 pb-2 text-white/60 text-sm" dir="ltr">{user.email}</p>
        <button onClick={logout} className="flex items-center gap-3 px-4 py-3 text-white/70 hover:text-white transition-colors">
          <LogOut className="w-5 h-5" /> יציאה
        </button>
      </div>

      {/* Main Content */}
      <div className="flex-1 p-6 md:p-10 overflow-y-auto">
        {authError && (
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-2xl p-4 mb-6 flex items-center justify-between gap-4">
            <span>{authError}</span>
            <button onClick={logout} className="font-bold shrink-0">יציאה והחלפת חשבון</button>
          </div>
        )}
        
        {loading ? (
          <div className="flex justify-center items-center h-full">
            <Loader2 className="w-12 h-12 animate-spin text-primary/30" />
          </div>
        ) : (
          <>
            {/* TAB: CALENDAR */}
            {activeTab === "calendar" && (
              <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-8 animate-in fade-in">
                <div className="flex justify-between items-center mb-6">
                  <h2 className="text-2xl font-bold text-primary">היומן שלי</h2>
                  <div className="flex gap-2">
                    <button onClick={() => setShowBookClient(!showBookClient)} className="flex items-center gap-2 px-4 py-2 bg-primary text-white font-bold rounded-lg hover:bg-primary/90 transition-colors">
                      <Plus className="w-4 h-4" /> קבע פגישה ללקוח
                    </button>
                    <button onClick={() => setShowAddEvent(!showAddEvent)} className="flex items-center gap-2 px-4 py-2 bg-accent text-white font-bold rounded-lg hover:bg-accent/90 transition-colors">
                      <Plus className="w-4 h-4" /> הוסף חסימה/אירוע
                    </button>
                  </div>
                </div>

                {showBookClient && (
                  <form onSubmit={handleBookClient} className="bg-primary/5 p-6 rounded-2xl mb-8 border border-primary/10 flex flex-wrap gap-4 items-end">
                    <div className="flex-1 min-w-[200px]">
                      <label className="block text-sm font-medium text-primary mb-1">לקוח מהמאגר</label>
                      <select value={bookClient.clientId} onChange={e => setBookClient({...bookClient, clientId: e.target.value})} className="w-full p-3 rounded-xl border border-white bg-white">
                        <option value="">לקוח חדש, למלא שם וטלפון</option>
                        {clients.map((c: any) => <option key={c.id} value={c.id}>{c.name} · {c.phone}</option>)}
                      </select>
                    </div>
                    {!bookClient.clientId && (<>
                      <div className="w-44">
                        <label className="block text-sm font-medium text-primary mb-1">שם</label>
                        <input type="text" required value={bookClient.name} onChange={e => setBookClient({...bookClient, name: e.target.value})} className="w-full p-3 rounded-xl border border-white" />
                      </div>
                      <div className="w-40">
                        <label className="block text-sm font-medium text-primary mb-1">טלפון</label>
                        <input type="tel" required value={bookClient.phone} onChange={e => setBookClient({...bookClient, phone: e.target.value})} className="w-full p-3 rounded-xl border border-white" dir="ltr" />
                      </div>
                    </>)}
                    <div className="w-52">
                      <label className="block text-sm font-medium text-primary mb-1">שירות</label>
                      <select value={bookClient.serviceId} onChange={e => setBookClient({...bookClient, serviceId: e.target.value})} className="w-full p-3 rounded-xl border border-white bg-white">
                        <option value="">לפי מחיר לקוח</option>
                        {(settings?.services || []).map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
                      </select>
                    </div>
                    <div className="w-44">
                      <label className="block text-sm font-medium text-primary mb-1">תאריך</label>
                      <input type="date" required value={bookClient.date} onChange={e => { setBookClient({...bookClient, date: e.target.value, time: ""}); loadBookSlots(e.target.value); }} className="w-full p-3 rounded-xl border border-white" dir="ltr" />
                    </div>
                    <div className="w-32">
                      <label className="block text-sm font-medium text-primary mb-1">שעה</label>
                      <input type="time" required value={bookClient.time} onChange={e => setBookClient({...bookClient, time: e.target.value})} className="w-full p-3 rounded-xl border border-white" dir="ltr" />
                    </div>
                    <button type="submit" className="px-6 py-3 bg-primary text-white font-bold rounded-xl hover:bg-primary/90 h-[50px]">
                      קבע ושלח אישור SMS
                    </button>
                    {bookClient.date && (
                      <div className="w-full">
                        <p className="text-sm font-medium text-primary mb-2">שעות ביום שנבחר, לחץ על שעה פנויה</p>
                        {bookSlotsLoading ? <p className="text-sm text-primary/60">טוען שעות...</p> :
                         bookSlots.length === 0 ? <p className="text-sm text-primary/60">אין שעות ביום הזה, היום סגור או מלא.</p> : (
                          <div className="flex flex-wrap gap-2">
                            {bookSlots.map((s) => (
                              <button key={s.time} type="button" disabled={!s.available}
                                onClick={() => setBookClient({ ...bookClient, time: s.time })}
                                className={`px-4 py-2 rounded-xl border font-bold ${!s.available ? "bg-primary/5 text-primary/35 border-transparent cursor-not-allowed" : bookClient.time === s.time ? "bg-primary text-white border-primary" : "bg-white text-primary border-primary/20 hover:border-primary"}`}>
                                {s.time}{!s.available && <span className="block text-xs font-normal">תפוס</span>}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </form>
                )}

                {showAddEvent && (
                  <form onSubmit={handleAddPrivateEvent} className="bg-primary/5 p-6 rounded-2xl mb-8 border border-primary/10 flex flex-wrap gap-4 items-end">
                    <div className="flex-1 min-w-[200px]">
                      <label className="block text-sm font-medium text-primary mb-1">כותרת האירוע</label>
                      <input type="text" required value={newEvent.title} onChange={e => setNewEvent({...newEvent, title: e.target.value})} className="w-full p-3 rounded-xl border border-white" />
                    </div>
                    <div className="w-48">
                      <label className="block text-sm font-medium text-primary mb-1">תאריך</label>
                      <input type="date" required value={newEvent.date} onChange={e => setNewEvent({...newEvent, date: e.target.value})} className="w-full p-3 rounded-xl border border-white" dir="ltr" />
                    </div>
                    <div className="w-32">
                      <label className="block text-sm font-medium text-primary mb-1">שעה</label>
                      <input type="time" required value={newEvent.time} onChange={e => setNewEvent({...newEvent, time: e.target.value})} className="w-full p-3 rounded-xl border border-white" dir="ltr" />
                    </div>
                    <button type="submit" className="px-6 py-3 bg-primary text-white font-bold rounded-xl hover:bg-primary/90 h-[50px]">
                      שמור
                    </button>
                  </form>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full text-right">
                    <thead>
                      <tr className="border-b-2 border-gray-100 text-primary/60 text-sm">
                        <th className="pb-3 px-4 font-medium">תאריך ושעה</th>
                        <th className="pb-3 px-4 font-medium">לקוח / אירוע</th>
                        <th className="pb-3 px-4 font-medium">נושא</th>
                        <th className="pb-3 px-4 font-medium text-center">פעולות</th>
                      </tr>
                    </thead>
                    <tbody>
                      {appointments.map((apt) => (
                        <tr key={apt.id} className={`border-b border-gray-50 hover:bg-gray-50/50 transition-colors ${apt.isPrivate ? 'bg-orange-50/30' : ''}`}>
                          <td className="py-4 px-4 font-bold text-primary">
                            {format(parseISO(apt.date), "d בMMMM", { locale: he })} | <span dir="ltr">{apt.time}</span>
                          </td>
                          <td className="py-4 px-4">
                            <div className={`font-bold ${apt.isPrivate ? 'text-orange-600' : 'text-primary'}`}>{apt.name}</div>
                            {!apt.isPrivate && <div className="text-sm text-primary/60" dir="ltr">{apt.phone}</div>}
                            {!apt.isPrivate && (
                              <div className="text-xs text-primary/60 mt-1">
                                {apt.price != null && <span>{apt.price} ₪{apt.isNewClient ? " · לקוח חדש" : " · לקוח קבוע"} · </span>}
                                <span>אישור SMS: {smsLabel(apt.smsConfirmationStatus)} · תזכורת: {smsLabel(apt.smsReminderStatus)} · תשלום: {apt.paymentStatus === "paid" ? "שולם" : "טרם שולם"}</span>
                              </div>
                            )}
                          </td>
                          <td className="py-4 px-4 text-primary/70 max-w-[200px] truncate" title={apt.topic}>{apt.topic}</td>
                          <td className="py-4 px-4 flex items-center justify-center gap-2">
                            {!apt.isPrivate && (
                              <button 
                                onClick={() => { setCurrentAppointment(apt); setNoteText(apt.notes || ""); setShowNoteModal(true); }}
                                className={`p-2 rounded-lg transition-colors ${apt.notes ? 'bg-blue-100 text-blue-600' : 'text-primary/40 hover:bg-primary/5'}`}
                                title={apt.notes ? "צפה בסיכום" : "הוסף סיכום"}
                              >
                                <BookOpen className="w-4 h-4" />
                              </button>
                            )}
                            {!apt.isPrivate && apt.smsConfirmationStatus === "pending" && (
                              <button onClick={() => handleMarkSmsSent(apt.id, "confirmation")} className="px-2 py-1 text-xs rounded-lg bg-green-100 text-green-700 hover:bg-green-200 transition-colors" title="סמן אישור SMS נשלח">
                                סמן אישור SMS נשלח
                              </button>
                            )}
                            {!apt.isPrivate && apt.smsReminderStatus === "pending" && (
                              <button onClick={() => handleMarkSmsSent(apt.id, "reminder")} className="px-2 py-1 text-xs rounded-lg bg-green-100 text-green-700 hover:bg-green-200 transition-colors" title="סמן תזכורת SMS נשלחה">
                                סמן תזכורת SMS נשלחה
                              </button>
                            )}
                            {!apt.isPrivate && (
                              <button onClick={() => handleTogglePaid(apt)} className="px-2 py-1 text-xs rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors" title="סמן שולם או טרם שולם">
                                {apt.paymentStatus === "paid" ? "סמן טרם שולם" : "סמן שולם"}
                              </button>
                            )}
                            <button onClick={() => handleDeleteApt(apt.id)} className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors" title="מחק">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB: CLIENTS */}
            {activeTab === "clients" && (
              <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-8 animate-in fade-in">
                {/* ... existing clients UI ... */}
                <div className="flex justify-between items-center mb-6">
                  <h2 className="text-2xl font-bold text-primary">מאגר לקוחות</h2>
                  <button onClick={() => setShowAddClient(!showAddClient)} className="flex items-center gap-2 px-4 py-2 bg-accent text-white font-bold rounded-lg hover:bg-accent/90 transition-colors">
                    <Plus className="w-4 h-4" /> לקוח חדש
                  </button>
                </div>

                {showAddClient && (
                  <form onSubmit={handleAddClient} className="bg-primary/5 p-6 rounded-2xl mb-8 border border-primary/10 flex flex-wrap gap-4 items-end">
                    <div className="flex-1 min-w-[200px]">
                      <label className="block text-sm font-medium text-primary mb-1">שם מלא</label>
                      <input type="text" required value={newClient.name} onChange={e => setNewClient({...newClient, name: e.target.value})} className="w-full p-3 rounded-xl border border-white" />
                    </div>
                    <div className="w-48">
                      <label className="block text-sm font-medium text-primary mb-1">טלפון</label>
                      <input type="tel" required value={newClient.phone} onChange={e => setNewClient({...newClient, phone: e.target.value})} className="w-full p-3 rounded-xl border border-white" dir="ltr" />
                    </div>
                    <div className="w-48">
                      <label className="block text-sm font-medium text-primary mb-1">אימייל (אופציונלי)</label>
                      <input type="email" value={newClient.email} onChange={e => setNewClient({...newClient, email: e.target.value})} className="w-full p-3 rounded-xl border border-white" dir="ltr" />
                    </div>
                    <button type="submit" className="px-6 py-3 bg-primary text-white font-bold rounded-xl hover:bg-primary/90 h-[50px]">
                      הוסף לקוח
                    </button>
                  </form>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full text-right">
                    <thead>
                      <tr className="border-b-2 border-gray-100 text-primary/60 text-sm">
                        <th className="pb-3 px-4 font-medium">שם הלקוח</th>
                        <th className="pb-3 px-4 font-medium">טלפון</th>
                        <th className="pb-3 px-4 font-medium">אימייל</th>
                      </tr>
                    </thead>
                    <tbody>
                      {clients.map((client) => (
                        <tr key={client.id} className="border-b border-gray-50 hover:bg-gray-50/50 transition-colors">
                          <td className="py-4 px-4 font-bold text-primary">{client.name}</td>
                          <td className="py-4 px-4 text-primary/70" dir="ltr">{client.phone}</td>
                          <td className="py-4 px-4 text-primary/70" dir="ltr">{client.email || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB: SETTINGS */}
            {activeTab === "settings" && !settings && (
              <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-8 max-w-4xl">
                <h2 className="text-2xl font-bold text-primary mb-4">הגדרות מערכת</h2>
                <p className="text-primary/70 mb-6">ההגדרות לא נטענו. נסה לטעון שוב.</p>
                <button onClick={fetchData} className="px-6 py-3 bg-primary text-white font-bold rounded-xl hover:bg-primary/90">
                  טען הגדרות שוב
                </button>
              </div>
            )}
            {activeTab === "settings" && settings && (
              <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-8 animate-in fade-in max-w-4xl">
                <div className="flex justify-between items-center mb-8">
                  <h2 className="text-2xl font-bold text-primary flex items-center gap-3">
                    <SettingsIcon className="w-6 h-6 text-accent" /> הגדרות מערכת
                  </h2>
                  <button onClick={handleSaveSettings} className="flex items-center gap-2 px-6 py-2 bg-primary text-white font-bold rounded-lg hover:bg-primary/90 transition-colors">
                    <Save className="w-4 h-4" /> שמור שינויים
                  </button>
                </div>

                <div className="space-y-12">
                  
                  {/* Working Hours */}
                  <section>
                    <h3 className="text-xl font-bold text-primary mb-4 border-b border-gray-100 pb-2">שעות פעילות וימי עבודה</h3>
                    <p className="text-sm text-primary/60 mb-6">הגדר באילו שעות היומן פתוח בכל יום בשבוע. שעות תפוסות קבועות יוצגו ללקוח כתפוסות, לא כסגורות. סימון כיבוי "פתוח" יחסום את היום לחלוטין.</p>
                    
                    <div className="grid gap-4">
                      {Object.keys(settings.schedule).map((dayIndexStr) => {
                        const dayIndex = parseInt(dayIndexStr);
                        const schedule = settings.schedule[dayIndex];
                        return (
                          <div key={dayIndex} className="flex flex-wrap items-center gap-4 bg-gray-50 p-4 rounded-xl border border-gray-100">
                            <div className="w-24 font-bold text-primary">{DAYS_HE[dayIndex]}</div>
                            
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input 
                                type="checkbox" 
                                checked={schedule.active}
                                onChange={(e) => {
                                  const newSettings = {...settings};
                                  newSettings.schedule[dayIndex].active = e.target.checked;
                                  setSettings(newSettings);
                                }}
                                className="w-5 h-5 accent-accent"
                              />
                              <span className="text-sm text-primary/70">פתוח</span>
                            </label>

                            {schedule.active ? (
                              <div className="flex items-center gap-3 mr-auto">
                                <div className="flex flex-col">
                                  <span className="text-xs text-primary/50 mb-1">משעה</span>
                                  <input 
                                    type="time" 
                                    value={schedule.start}
                                    onChange={(e) => {
                                      const newSettings = {...settings};
                                      newSettings.schedule[dayIndex].start = e.target.value;
                                      setSettings(newSettings);
                                    }}
                                    className="p-2 rounded-lg border border-gray-200 outline-none"
                                    dir="ltr"
                                  />
                                </div>
                                <span className="mt-4">-</span>
                                <div className="flex flex-col">
                                  <span className="text-xs text-primary/50 mb-1">עד שעה</span>
                                  <input 
                                    type="time" 
                                    value={schedule.end}
                                    onChange={(e) => {
                                      const newSettings = {...settings};
                                      newSettings.schedule[dayIndex].end = e.target.value;
                                      setSettings(newSettings);
                                    }}
                                    className="p-2 rounded-lg border border-gray-200 outline-none"
                                    dir="ltr"
                                  />
                                </div>
                              </div>
                            ) : (
                              <div className="mr-auto text-primary/40 font-medium text-sm bg-gray-200/50 px-4 py-2 rounded-lg">
                                סגור ביום זה
                              </div>
                            )}
                            {schedule.active && (
                              <div className="w-full flex flex-wrap items-center gap-2 pt-2 border-t border-gray-100">
                                <span className="text-xs font-bold text-primary/60">שעות תפוסות קבועות:</span>
                                {(schedule.blocked || []).map((win, wi) => (
                                  <span key={wi} className="flex items-center gap-1 bg-gray-200/70 rounded-lg px-2 py-1">
                                    <input type="time" value={win.start} dir="ltr" className="bg-transparent outline-none text-sm"
                                      onChange={(e) => { const ns = {...settings}; ns.schedule[dayIndex].blocked![wi].start = e.target.value; setSettings(ns); }} />
                                    <span>-</span>
                                    <input type="time" value={win.end} dir="ltr" className="bg-transparent outline-none text-sm"
                                      onChange={(e) => { const ns = {...settings}; ns.schedule[dayIndex].blocked![wi].end = e.target.value; setSettings(ns); }} />
                                    <button className="text-red-400 px-1" title="מחק חסימה"
                                      onClick={() => { const ns = {...settings}; ns.schedule[dayIndex].blocked!.splice(wi, 1); setSettings(ns); }}>×</button>
                                  </span>
                                ))}
                                <button className="text-xs text-accent font-bold hover:underline"
                                  onClick={() => { const ns = {...settings}; if (!ns.schedule[dayIndex].blocked) ns.schedule[dayIndex].blocked = []; ns.schedule[dayIndex].blocked!.push({ start: "10:00", end: "13:00" }); setSettings(ns); }}>
                                  + הוסף שעות תפוסות
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>

                  {/* Services / Pricing */}
                  <section>
                    <div className="flex justify-between items-center mb-4 border-b border-gray-100 pb-2">
                      <h3 className="text-xl font-bold text-primary">סוגי טיפולים ומחירון</h3>
                      <button 
                        onClick={() => {
                          const newSettings = {...settings};
                          newSettings.services.push({ id: Date.now().toString(), name: "שירות חדש", durationMinutes: 60, price: 350, bufferMinutes: 30 });
                          setSettings(newSettings);
                        }}
                        className="text-sm flex items-center gap-1 text-accent font-bold hover:underline"
                      >
                        <Plus className="w-4 h-4" /> הוסף שירות
                      </button>
                    </div>
                    <p className="text-sm text-primary/60 mb-6">
                      אלו האפשרויות שהלקוח יראה לפני קביעת השעה. משך הזמן יקבע אוטומטית כמה זמן ייחסם ביומן.
                      <br />
                      להרצת מבצע (למשל &quot;99 ₪ ← ללא עלות&quot;): שדה &quot;מחיר לתשלום&quot; הוא הסכום שהלקוח ישלם בפועל,
                      ושדה &quot;מחיר רגיל לפני מבצע&quot; הוא הסכום הישן שיוצג עם קו חוצה. כדי לבטל מבצע, רוקנו את שדה המחיר הרגיל.
                      <br />
                      ניתן לשנות את סדר הופעת השירותים בעמוד ההזמנה באמצעות החצים שמשמאל לכל שורה.
                    </p>

                    <div className="grid gap-4">
                      {settings.services.map((service, index) => (
                        <div key={service.id} className="flex flex-wrap items-center gap-4 bg-primary/5 p-4 rounded-xl border border-primary/10">
                          <div className="flex flex-col gap-1 mt-6">
                            <button
                              onClick={() => {
                                if (index === 0) return;
                                const newSettings = {...settings};
                                const arr = [...newSettings.services];
                                [arr[index - 1], arr[index]] = [arr[index], arr[index - 1]];
                                newSettings.services = arr;
                                setSettings(newSettings);
                              }}
                              disabled={index === 0}
                              className="p-1 text-primary/50 hover:bg-primary/10 rounded disabled:opacity-20 disabled:hover:bg-transparent"
                              title="הזז למעלה"
                            >
                              <ArrowUp className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => {
                                if (index === settings.services.length - 1) return;
                                const newSettings = {...settings};
                                const arr = [...newSettings.services];
                                [arr[index + 1], arr[index]] = [arr[index], arr[index + 1]];
                                newSettings.services = arr;
                                setSettings(newSettings);
                              }}
                              disabled={index === settings.services.length - 1}
                              className="p-1 text-primary/50 hover:bg-primary/10 rounded disabled:opacity-20 disabled:hover:bg-transparent"
                              title="הזז למטה"
                            >
                              <ArrowDown className="w-4 h-4" />
                            </button>
                          </div>
                          <div className="flex-1 min-w-[200px]">
                            <span className="text-xs text-primary/50 mb-1 block">שם השירות</span>
                            <input 
                              type="text" 
                              value={service.name}
                              onChange={(e) => {
                                const newSettings = {...settings};
                                newSettings.services[index].name = e.target.value;
                                setSettings(newSettings);
                              }}
                              className="w-full p-2 rounded-lg border border-white outline-none font-bold text-primary"
                            />
                          </div>
                          <div className="w-32">
                            <span className="text-xs text-primary/50 mb-1 block">אורך (בדקות)</span>
                            <input 
                              type="number" 
                              value={service.durationMinutes}
                              onChange={(e) => {
                                const newSettings = {...settings};
                                newSettings.services[index].durationMinutes = parseInt(e.target.value) || 30;
                                setSettings(newSettings);
                              }}
                              className="w-full p-2 rounded-lg border border-white outline-none"
                              dir="ltr"
                            />
                          </div>
                          <div className="w-32">
                            <span className="text-xs text-primary/50 mb-1 block">מחיר לתשלום (₪)</span>
                            <input
                              type="number"
                              value={service.price}
                              onChange={(e) => {
                                const newSettings = {...settings};
                                newSettings.services[index].price = parseInt(e.target.value) || 0;
                                setSettings(newSettings);
                              }}
                              className="w-full p-2 rounded-lg border border-white outline-none"
                              dir="ltr"
                            />
                          </div>
                          <div className="w-40">
                            <span className="text-xs text-primary/50 mb-1 block">מחיר רגיל לפני מבצע (קו חוצה)</span>
                            <input
                              type="number"
                              placeholder="השאר ריק = אין מבצע"
                              value={service.originalPrice ?? ""}
                              onChange={(e) => {
                                const newSettings = {...settings};
                                const val = e.target.value;
                                newSettings.services[index].originalPrice = val === "" ? undefined : (parseInt(val) || 0);
                                setSettings(newSettings);
                              }}
                              className="w-full p-2 rounded-lg border border-white outline-none"
                              dir="ltr"
                            />
                          </div>
                          <div className="w-32">
                            <span className="text-xs text-primary/50 mb-1 block">מנוחה אחרי (דק')</span>
                            <input
                              type="number"
                              value={service.bufferMinutes || 0}
                              onChange={(e) => {
                                const newSettings = {...settings};
                                newSettings.services[index].bufferMinutes = parseInt(e.target.value) || 0;
                                setSettings(newSettings);
                              }}
                              className="w-full p-2 rounded-lg border border-white outline-none"
                              dir="ltr"
                            />
                          </div>
                          <button 
                            onClick={() => {
                              if(settings.services.length === 1) {
                                alert("חובה להשאיר לפחות שירות אחד במערכת.");
                                return;
                              }
                              const newSettings = {...settings};
                              newSettings.services.splice(index, 1);
                              setSettings(newSettings);
                            }}
                            className="mt-6 p-2 text-red-400 hover:bg-red-50 rounded-lg transition-colors"
                            title="מחק שירות"
                          >
                            <Trash2 className="w-5 h-5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* Payment Info */}
                  <section>
                    <h3 className="text-xl font-bold text-primary mb-4 border-b border-gray-100 pb-2">תשלום</h3>
                    <p className="text-sm text-primary/60 mb-6">קישורי התשלום שיישלחו ללקוח בהודעת האישור והתזכורת, ויופיעו במסך סיום הקביעה.</p>
                    <div className="grid gap-4 md:grid-cols-2">
                      <div>
                        <span className="text-xs text-primary/50 mb-1 block">קישור ביט</span>
                        <input
                          type="url"
                          value={settings.payment?.bitLink || ""}
                          onChange={(e) => {
                            const newSettings = {...settings, payment: {...settings.payment, bitLink: e.target.value}};
                            setSettings(newSettings);
                          }}
                          className="w-full p-2 rounded-lg border border-gray-200 outline-none"
                          dir="ltr"
                          placeholder="https://www.bitpay.co.il/app/me/..."
                        />
                      </div>
                      <div>
                        <span className="text-xs text-primary/50 mb-1 block">קישור פייבוקס</span>
                        <input
                          type="url"
                          value={settings.payment?.payboxLink || ""}
                          onChange={(e) => {
                            const newSettings = {...settings, payment: {...settings.payment, payboxLink: e.target.value}};
                            setSettings(newSettings);
                          }}
                          className="w-full p-2 rounded-lg border border-gray-200 outline-none"
                          dir="ltr"
                          placeholder="https://..."
                        />
                      </div>
                    </div>
                  </section>

                  {/* SMS Automation */}
                  <section>
                    <h3 className="text-xl font-bold text-primary mb-4 border-b border-gray-100 pb-2">אוטומציית SMS</h3>
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.automation?.blockOwnerSms === true}
                        onChange={(e) => setSettings({...settings, automation: {...settings.automation, blockOwnerSms: e.target.checked}})}
                        className="mt-1 w-5 h-5"
                      />
                      <span className="text-sm text-primary/70">
                        חסום SMS למספר הטלפון שלי. להשאיר כבוי בבדיקה החיצונית הראשונה, כדי לראות שהאישור מגיע, ולהדליק אחרי הבדיקה.
                      </span>
                    </label>
                  </section>

                  {/* Contact Info */}
                  <section>
                    <h3 className="text-xl font-bold text-primary mb-4 border-b border-gray-100 pb-2">פרטי התקשרות</h3>
                    <p className="text-sm text-primary/60 mb-6">פרטים אלו יוצגו לציבור בעמוד קביעת הפגישה.</p>
                    <div className="grid gap-4 md:grid-cols-3">
                      <div>
                        <span className="text-xs text-primary/50 mb-1 block">טלפון</span>
                        <input
                          type="tel"
                          value={settings.contact?.phone || ""}
                          onChange={(e) => {
                            const newSettings = {...settings, contact: {...settings.contact, phone: e.target.value}};
                            setSettings(newSettings);
                          }}
                          className="w-full p-2 rounded-lg border border-gray-200 outline-none"
                          dir="ltr"
                        />
                      </div>
                      <div>
                        <span className="text-xs text-primary/50 mb-1 block">אימייל</span>
                        <input
                          type="email"
                          value={settings.contact?.email || ""}
                          onChange={(e) => {
                            const newSettings = {...settings, contact: {...settings.contact, email: e.target.value}};
                            setSettings(newSettings);
                          }}
                          className="w-full p-2 rounded-lg border border-gray-200 outline-none"
                          dir="ltr"
                        />
                      </div>
                      <div>
                        <span className="text-xs text-primary/50 mb-1 block">כתובת</span>
                        <input
                          type="text"
                          value={settings.contact?.address || ""}
                          onChange={(e) => {
                            const newSettings = {...settings, contact: {...settings.contact, address: e.target.value}};
                            setSettings(newSettings);
                          }}
                          className="w-full p-2 rounded-lg border border-gray-200 outline-none"
                        />
                      </div>
                    </div>
                  </section>

                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Note Modal */}
      {showNoteModal && currentAppointment && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg overflow-hidden animate-in zoom-in-95">
            <div className="bg-primary p-4 flex justify-between items-center text-white">
              <h3 className="font-bold font-display">תקציר פגישה: {currentAppointment.name}</h3>
              <button onClick={() => setShowNoteModal(false)}><X className="w-5 h-5" /></button>
            </div>
            <div className="p-6">
              <p className="text-sm text-primary/60 mb-4">
                תאריך: <span dir="ltr">{currentAppointment.date} {currentAppointment.time}</span>
              </p>
              <textarea 
                rows={6}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="כתוב כאן הערות, סיכומים, משימות לפעם הבאה..."
                className="w-full p-4 rounded-xl border border-primary/20 focus:border-accent outline-none resize-none mb-4"
              ></textarea>
              <div className="flex justify-end gap-3">
                <button onClick={() => setShowNoteModal(false)} className="px-4 py-2 text-primary font-bold hover:bg-primary/5 rounded-lg">ביטול</button>
                <button onClick={handleSaveNote} className="px-6 py-2 bg-accent text-white font-bold rounded-lg hover:bg-accent/90">שמור תקציר</button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
