// Shape of GET /api/events, served by the Worker in worker/events.ts.
// Dates and times are the church's local wall-clock values (America/Chicago), so they are
// formatted as-is and never converted to the visitor's time zone.
export type PublicEvent = {
  id: string;
  title: string;
  description: string;
  date: string;
  endDate: string;
  startTime: string | null;
  endTime: string | null;
  repeats: string | null;
  location: { name: string | null; address: string | null } | null;
  imageUrl: string | null;
};

export type PublicEventsResponse = {
  events: PublicEvent[];
  updatedAt: string;
};

export async function fetchPublicEvents(signal?: AbortSignal): Promise<PublicEvent[]> {
  const response = await fetch("/api/events", { headers: { Accept: "application/json" }, signal });
  if (!response.ok) throw new Error(`Events request failed with status ${response.status}`);
  const body = (await response.json()) as Partial<PublicEventsResponse>;
  if (!Array.isArray(body.events)) throw new Error("Events response was not in the expected format");
  return body.events;
}

function toUtcDate(date: string, time = "00:00"): Date {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  return new Date(Date.UTC(year, month - 1, day, hour, minute));
}

const dateFormat = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const timeFormat = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: "UTC" });
const monthFormat = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });
const churchDayFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit",
});

export function formatEventDate(event: PublicEvent): string {
  const days = event.endDate !== event.date
    ? `${dateFormat.format(toUtcDate(event.date))} – ${dateFormat.format(toUtcDate(event.endDate))}`
    : dateFormat.format(toUtcDate(event.date));
  if (!event.startTime) return `${days} · All day`;
  const start = timeFormat.format(toUtcDate(event.date, event.startTime));
  if (!event.endTime) return `${days} · ${start}`;
  return `${days} · ${start} – ${timeFormat.format(toUtcDate(event.date, event.endTime))}`;
}

export function eventDateParts(date: string): { month: string; day: string } {
  const value = toUtcDate(date);
  return { month: monthFormat.format(value), day: String(value.getUTCDate()) };
}

// Filter both the upstream query and cached events by the same calendar day in Arlington.
export function churchToday(now = new Date()): string {
  const parts = churchDayFormat.formatToParts(now);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}
