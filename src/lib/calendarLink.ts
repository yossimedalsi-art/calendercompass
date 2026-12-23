export function getGoogleCalendarLink(date: string, time: string, title: string, details: string, durationMinutes = 60): string {
  // Booking slots are Israel wall-clock times, not the visitor's local timezone.
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  // Format floating wall-clock timestamps using UTC solely for calendar math.
  const start = new Date(Date.UTC(year, month - 1, day, hour, minute));
  const end = new Date(start.getTime() + durationMinutes * 60000);
  const formatTime = (value: Date) => value.toISOString().slice(0, 19).replace(/[-:]/g, "");
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    details,
    dates: `${formatTime(start)}/${formatTime(end)}`,
    ctz: "Asia/Jerusalem",
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
