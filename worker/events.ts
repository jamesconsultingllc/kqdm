import type { PublicEvent, PublicEventsResponse } from "../src/lib/public-events";
import { errorResponse, jsonResponse } from "./http";

const API_BASE = "https://api.chmeetings.com/api/v1";
// The church is in Arlington, Texas; ChMeetings dates and times are in church-local time.
const CHURCH_TIME_ZONE = "America/Chicago";
const WINDOW_MONTHS = 6;
const PAGE_SIZE = 100;
const MAX_PAGES = 5;
const MAX_EVENTS = 50;
const MAX_RECURRING_LOOKUPS = 20;
const UPSTREAM_TIMEOUT_MS = 8_000;
// ChMeetings allows 100 requests per 20 seconds per key, so visitors read a shared D1 copy.
const FRESH_FOR_MS = 15 * 60_000;
const BROWSER_CACHE = "public, max-age=300";
const CACHE_KEY = "chmeetings:public-events:v1";
const IMAGE_HOST = "cdne-chmeetings-content.azureedge.net";
const MAX_TITLE = 200;
const MAX_LOCATION = 300;
const MAX_DESCRIPTION = 600;

type Nullable<T> = T | null | undefined;

type ChmLocation = { name?: Nullable<string>; formatted_address?: Nullable<string> };

type ChmRecurrence = {
  recurrence_pattern?: Nullable<string>;
  frequency?: Nullable<string>;
  interval?: Nullable<number | string>;
  monthly?: Nullable<{
    type?: Nullable<string>;
    by_month_day?: Nullable<number | string>;
    by_set_positions?: Nullable<Nullable<string>[]>;
    by_week_day?: Nullable<string>;
  }>;
};

type ChmEvent = {
  id?: Nullable<number | string>;
  title?: Nullable<string>;
  description?: Nullable<string>;
  start_date?: Nullable<string>;
  schedule?: Nullable<{
    all_day?: Nullable<boolean>;
    start_time?: Nullable<string>;
    end_time?: Nullable<string>;
    duration_days?: Nullable<number | string>;
  }>;
  recurrence?: Nullable<ChmRecurrence>;
  location?: Nullable<ChmLocation>;
  visibility?: Nullable<string>;
  image_url?: Nullable<string>;
};

type ChmOccurrence = {
  title?: Nullable<string>;
  description?: Nullable<string>;
  start?: Nullable<string>;
  end?: Nullable<string>;
  image_url?: Nullable<string>;
  location?: Nullable<ChmLocation>;
};

type ChmPage<T> = { data?: Nullable<T[]> };

type Fetcher = (input: string, init: RequestInit) => Promise<Response>;

export type EventsEnv = { DB: D1Database; CHMEETINGS_API_KEY?: string };

export type EventsDeps = { fetcher?: Fetcher; now?: () => Date };

class UpstreamError extends Error {
  constructor(readonly status: number) {
    super(`ChMeetings responded with HTTP ${status}`);
    this.name = "UpstreamError";
  }
}

// ---------- Dates ----------

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;

function validDate(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = DATE_PATTERN.exec(value);
  if (!match) return null;
  const parsed = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return parsed.toISOString().slice(0, 10) === value ? value : null;
}

function validTime(value: unknown): string | null {
  return typeof value === "string" && TIME_PATTERN.test(value) ? value.slice(0, 5) : null;
}

function shiftDate(date: string, { days = 0, months = 0 }: { days?: number; months?: number }): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 + months, day + days)).toISOString().slice(0, 10);
}

export function churchToday(now: Date): string {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: CHURCH_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function toInteger(value: unknown): number | null {
  if (typeof value === "number" && Number.isInteger(value)) return value;
  if (typeof value === "string" && /^-?\d+$/.test(value)) return Number(value);
  return null;
}

function durationDays(event: ChmEvent): number {
  const days = toInteger(event.schedule?.duration_days) ?? 0;
  return Math.min(Math.max(days, 0), 31);
}

// ---------- Text ----------

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " ",
  rsquo: "\u2019", lsquo: "\u2018", rdquo: "\u201D", ldquo: "\u201C",
  ndash: "\u2013", mdash: "\u2014", hellip: "\u2026", bull: "\u2022",
};

function decodeEntities(text: string): string {
  return text.replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (entity, code: string) => {
    if (code[0] !== "#") return NAMED_ENTITIES[code.toLowerCase()] ?? entity;
    const point = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
    return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : entity;
  });
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max / 2 ? cut.slice(0, lastSpace) : cut).trimEnd()}\u2026`;
}

// ChMeetings descriptions are editor HTML. The site renders them as plain text, never as markup.
export function htmlToText(html: string): string {
  const text = html
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|blockquote)\s*>/gi, "\n")
    .replace(/<[^>]*>/g, "");
  return decodeEntities(text)
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/\s+/g, " ").trim();
  return text ? truncate(text, max) : null;
}

export function safeImageUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.hostname !== IMAGE_HOST || url.port || url.username || url.password) return null;
    url.searchParams.set("width", "900");
    url.searchParams.set("quality", "80");
    return url.toString();
  } catch {
    return null;
  }
}

// ---------- Recurrence ----------

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const POSITIONS = ["first", "second", "third", "fourth", "last"];
const UNITS: Record<string, string> = { daily: "days", weekly: "weeks", monthly: "months", yearly: "years" };

const capitalize = (word: string) => word[0].toUpperCase() + word.slice(1);

function joinList(items: string[]): string {
  if (items.length <= 2) return items.join(" and ");
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

export function describeRecurrence(recurrence: ChmRecurrence): string {
  const frequency = recurrence.frequency ?? "";
  if (!(frequency in UNITS)) return "Repeats";
  const interval = toInteger(recurrence.interval) ?? 1;
  let text = interval > 1 ? `Repeats every ${interval} ${UNITS[frequency]}` : `Repeats ${frequency}`;
  const monthly = recurrence.monthly;
  if (frequency === "monthly" && monthly?.type === "by_day_position" && WEEKDAYS.includes(monthly.by_week_day ?? "")) {
    const positions = (monthly.by_set_positions ?? []).filter((position): position is string => POSITIONS.includes(position ?? ""));
    if (positions.length) text += ` on the ${joinList(positions)} ${capitalize(monthly.by_week_day as string)}`;
  }
  if (frequency === "monthly" && monthly?.type === "by_date") {
    const day = toInteger(monthly.by_month_day);
    if (day && day >= 1 && day <= 31) text += ` on day ${day}`;
  }
  return text;
}

// Weekly services are already listed under Service Times, so the Events page leaves them off.
function isWeekly(recurrence: Nullable<ChmRecurrence>): boolean {
  if (!recurrence) return false;
  return recurrence.frequency?.toLowerCase() === "weekly" || /(^|;)FREQ=WEEKLY(;|$)/i.test(recurrence.recurrence_pattern ?? "");
}

// ---------- Mapping ----------

type Timing = Pick<PublicEvent, "date" | "endDate" | "startTime" | "endTime">;

function toPublicEvent(event: ChmEvent, timing: Timing, details: ChmOccurrence): PublicEvent | null {
  const id = toInteger(event.id);
  const title = cleanText(details.title ?? event.title, MAX_TITLE);
  if (id === null || !title) return null;
  const location = details.location ?? event.location;
  const name = cleanText(location?.name, MAX_LOCATION);
  const address = cleanText(location?.formatted_address, MAX_LOCATION);
  const description = details.description ?? event.description;
  return {
    id: String(id),
    title,
    description: typeof description === "string" ? truncate(htmlToText(description), MAX_DESCRIPTION) : "",
    ...timing,
    repeats: event.recurrence ? describeRecurrence(event.recurrence) : null,
    location: name || address ? { name, address } : null,
    imageUrl: safeImageUrl(details.image_url ?? event.image_url),
  };
}

function oneTimeEvent(event: ChmEvent, today: string): PublicEvent | null {
  const date = validDate(event.start_date);
  if (!date) return null;
  const endDate = shiftDate(date, { days: durationDays(event) });
  if (endDate < today) return null;
  const startTime = event.schedule?.all_day ? null : validTime(event.schedule?.start_time);
  const endTime = startTime ? validTime(event.schedule?.end_time) : null;
  return toPublicEvent(event, { date, endDate, startTime, endTime }, {});
}

function nextOccurrence(event: ChmEvent, occurrence: ChmOccurrence): PublicEvent | null {
  const [startDate, startClock] = (occurrence.start ?? "").split("T");
  const date = validDate(startDate);
  if (!date) return null;
  const startTime = validTime(startClock);
  const endTime = startTime ? validTime((occurrence.end ?? "").split("T")[1]) : null;
  return toPublicEvent(event, { date, endDate: shiftDate(date, { days: durationDays(event) }), startTime, endTime }, occurrence);
}

const sortKey = (event: PublicEvent) => `${event.date}T${event.startTime ?? "00:00"}`;

// ---------- ChMeetings ----------

async function getJson<T>(fetcher: Fetcher, apiKey: string, path: string, params: Record<string, string | number>): Promise<T> {
  const url = new URL(`${API_BASE}${path}`);
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, String(value));
  const response = await fetcher(url.toString(), {
    headers: { apikey: apiKey, Accept: "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });
  if (!response.ok) throw new UpstreamError(response.status);
  return (await response.json()) as T;
}

// Only events marked "public" in ChMeetings leave the Worker; members-only and internal events never do.
// Weekly repeating events are left off too.
export async function loadPublicEvents(apiKey: string, today: string, fetcher: Fetcher): Promise<PublicEvent[]> {
  const to = shiftDate(today, { months: WINDOW_MONTHS });
  const listed: ChmEvent[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const body = await getJson<ChmPage<ChmEvent>>(fetcher, apiKey, "/events", { from: today, to, page, page_size: PAGE_SIZE });
    const data = body.data ?? [];
    listed.push(...data);
    if (data.length < PAGE_SIZE) break;
  }

  const publicEvents = listed.filter((event) => event.visibility === "public" && !isWeekly(event.recurrence));
  const recurring = publicEvents.filter((event) => event.recurrence && toInteger(event.id) !== null).slice(0, MAX_RECURRING_LOOKUPS);
  const repeating = await Promise.all(recurring.map(async (event) => {
    const body = await getJson<ChmPage<ChmOccurrence>>(fetcher, apiKey, `/events/${toInteger(event.id)}/occurrences`, { from: today, to, page: 1, page_size: 1 });
    const occurrence = body.data?.[0];
    return occurrence ? nextOccurrence(event, occurrence) : null;
  }));
  const oneTime = publicEvents.filter((event) => !event.recurrence).map((event) => oneTimeEvent(event, today));

  return [...oneTime, ...repeating]
    .filter((event): event is PublicEvent => event !== null)
    .sort((a, b) => sortKey(a).localeCompare(sortKey(b)))
    .slice(0, MAX_EVENTS);
}

// ---------- Cache ----------

type CacheRow = { body: string; fetched_at: number };

function errorLabel(error: unknown): string {
  if (error instanceof UpstreamError) return `HTTP ${error.status}`;
  return error instanceof Error ? error.name : "unknown error";
}

async function readCache(db: D1Database): Promise<CacheRow | null> {
  try {
    return await db.prepare("SELECT body, fetched_at FROM api_cache WHERE key = ?1").bind(CACHE_KEY).first<CacheRow>();
  } catch (error) {
    console.error("Reading the events cache failed:", errorLabel(error));
    return null;
  }
}

async function writeCache(db: D1Database, body: string, fetchedAt: number): Promise<void> {
  try {
    await db
      .prepare("INSERT INTO api_cache (key, body, fetched_at) VALUES (?1, ?2, ?3) ON CONFLICT (key) DO UPDATE SET body = excluded.body, fetched_at = excluded.fetched_at")
      .bind(CACHE_KEY, body, fetchedAt)
      .run();
  } catch (error) {
    console.error("Writing the events cache failed:", errorLabel(error));
  }
}

// ---------- Handler ----------

export async function handleEvents(request: Request, env: EventsEnv, deps: EventsDeps = {}): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return errorResponse(request, 405, "Method not allowed.", { Allow: "GET, HEAD" });
  }
  const now = deps.now?.() ?? new Date();
  const fetcher: Fetcher = deps.fetcher ?? ((input, init) => fetch(input, init));
  const success = (body: string) => jsonResponse(request, body, 200, { "Cache-Control": BROWSER_CACHE });
  const unavailable = () => errorResponse(request, 503, "Events are unavailable right now.");

  const cached = await readCache(env.DB);
  if (cached && now.getTime() - cached.fetched_at < FRESH_FOR_MS) return success(cached.body);

  if (!env.CHMEETINGS_API_KEY) {
    console.error("CHMEETINGS_API_KEY is not set.");
    return cached ? success(cached.body) : unavailable();
  }

  try {
    const events = await loadPublicEvents(env.CHMEETINGS_API_KEY, churchToday(now), fetcher);
    const body = JSON.stringify({ events, updatedAt: now.toISOString() } satisfies PublicEventsResponse);
    await writeCache(env.DB, body, now.getTime());
    return success(body);
  } catch (error) {
    // Serve the last good copy when ChMeetings is down or rate-limited.
    console.error("Refreshing events from ChMeetings failed:", errorLabel(error));
    return cached ? success(cached.body) : unavailable();
  }
}
