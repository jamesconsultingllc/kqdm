import { z } from "zod";
import { churchToday, type PublicEvent, type PublicEventsResponse } from "../src/lib/public-events";
import { ChMeetings, type Fetcher } from "./chmeetings";
import type { EventsRefresh } from "./events-refresh";
import { readBoundedJson } from "./json";
import { errorResponse, jsonResponse } from "./http";

const WINDOW_MONTHS = 6;
const PAGE_SIZE = 100;
const MAX_PAGES = 5;
const MAX_RECURRING_LOOKUPS = 20;
// ChMeetings allows 100 requests per 20 seconds per key, so visitors read a shared D1 copy.
const FRESH_FOR_MS = 15 * 60_000;
const MAX_CACHE_AGE_MS = 60 * 60_000;
const BROWSER_CACHE = "public, max-age=300";
const CACHE_KEY = "chmeetings:public-events:v1";
const IMAGE_HOST = "cdne-chmeetings-content.azureedge.net";
const MAX_TITLE = 200;
const MAX_LOCATION = 300;
const MAX_DESCRIPTION = 600;

const text = z.string().nullish();
const count = z.union([z.number(), z.string().regex(/^\d+$/).transform(Number)]).pipe(z.int().nonnegative());
const recurrence = z.object({
  recurrence_pattern: text,
  frequency: text,
  interval: count.nullish(),
  monthly: z.object({
    type: text,
    by_month_day: count.nullish(),
    by_set_positions: z.array(text).nullish(),
    by_week_day: text,
  }).nullish(),
});
const details = z.object({
  title: text,
  description: text,
  image_url: text,
  location: z.object({ name: text, formatted_address: text }).nullish(),
});
const eventSchema = details.extend({
  id: count,
  start_date: text,
  schedule: z.object({
    all_day: z.boolean().nullish(),
    start_time: text,
    end_time: text,
    duration_days: count.nullish(),
  }).nullish(),
  recurrence: recurrence.nullish(),
  visibility: z.string(),
});
const occurrenceSchema = details.extend({ start: z.string(), end: text });
const pageEnvelope = z.object({
  status_code: z.literal([200, "200"]).optional(),
  errors: z.array(z.string()).max(0).nullish(),
  paging: z.object({ page: count, page_size: count, total_count: count }).optional(),
});

type ChmRecurrence = z.input<typeof recurrence>;
type ChmEvent = z.infer<typeof eventSchema>;
type ChmOccurrence = z.infer<typeof occurrenceSchema>;

export type EventsEnv = {
  DB: D1Database;
  CHMEETINGS_API: string;
  CHMEETINGS_API_KEY?: string;
  EVENTS_REFRESH?: DurableObjectNamespace<EventsRefresh>;
};

export type EventsDeps = { fetcher?: Fetcher; now?: () => Date; refresh?: () => Promise<string | null> };

// retryAfterMs asks the shared refresh to pause before calling ChMeetings again.
export type RefreshResult = { body: string; retryAfterMs?: number } | { body: null; retryAfterMs: number };

const RETRY_AFTER_FAILURE_MS = 60_000;
const MAX_RETRY_AFTER_MS = 15 * 60_000;

class UpstreamError extends Error {
  constructor(readonly status: number, readonly retryAfterMs?: number) {
    super(`ChMeetings responded with HTTP ${status}`);
    this.name = "UpstreamError";
  }
}

function retryAfter(header: string | null): number | undefined {
  if (!header) return undefined;
  const seconds = Number(header);
  if (Number.isFinite(seconds)) return seconds * 1000;
  const date = Date.parse(header);
  return Number.isNaN(date) ? undefined : date - Date.now();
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
  const lastDay = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + months, Math.min(day, lastDay) + days)).toISOString().slice(0, 10);
}

function toInteger(value: unknown): number | null {
  if (typeof value === "number" && Number.isInteger(value)) return value;
  if (typeof value === "string" && /^-?\d+$/.test(value)) return Number(value);
  return null;
}

function durationDays(event: ChmEvent): number {
  // Only guards the date math against malformed values; real multi-day events keep their full length.
  return Math.min(event.schedule?.duration_days ?? 0, 3_650);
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
  let cut = text.slice(0, max - 1);
  const lastSpace = cut.search(/\s\S*$/);
  // Never leave half a link: break at a space, or drop a link cut off without one.
  if (lastSpace > max / 2) cut = cut.slice(0, lastSpace);
  else cut = cut.replace(/https?:\/\/\S*$/, "");
  return `${cut.trimEnd()}\u2026`;
}

const LINK = /<a\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a\s*>/gi;

// ChMeetings descriptions are editor HTML. The site renders them as plain text, never as markup. Links keep their
// web address as text (only http and https), which the page turns into a link.
export function htmlToText(html: string): string {
  const links: string[] = [];
  const text = html
    .replace(/\uE000/g, "")
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(LINK, (_, double?: string, single?: string, bare?: string, inner = "") => {
      const label = inner.replace(/<[^>]*>/g, "");
      let url: URL;
      try {
        url = new URL(decodeEntities(double ?? single ?? bare ?? "").trim());
      } catch {
        return label;
      }
      if (url.protocol !== "http:" && url.protocol !== "https:") return label;
      const placeholder = `\uE000${links.push(url.href) - 1}\uE000`;
      const shown = decodeEntities(label).trim();
      return !shown || shown === url.href || `${shown}/` === url.href ? ` ${placeholder} ` : `${label} (${placeholder})`;
    })
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|blockquote)\s*>/gi, "\n")
    .replace(/<[^>]*>/g, "");
  return decodeEntities(text)
    .replace(/\uE000(\d+)\uE000/g, (_, index: string) => links[Number(index)])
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
function isWeekly(recurrence: ChmEvent["recurrence"]): boolean {
  if (!recurrence) return false;
  return recurrence.frequency?.toLowerCase() === "weekly" || /(^|;)FREQ=WEEKLY(;|$)/i.test(recurrence.recurrence_pattern ?? "");
}

// ---------- Mapping ----------

type Timing = Pick<PublicEvent, "date" | "endDate" | "startTime" | "endTime">;

function toPublicEvent(event: ChmEvent, timing: Timing, details: ChmEvent | ChmOccurrence): PublicEvent | null {
  const title = cleanText(details.title ?? event.title, MAX_TITLE);
  if (!title) return null;
  const location = details.location ?? event.location;
  const name = cleanText(location?.name, MAX_LOCATION);
  const address = cleanText(location?.formatted_address, MAX_LOCATION);
  const description = details.description ?? event.description;
  return {
    id: String(event.id),
    title,
    description: typeof description === "string" ? truncate(htmlToText(description), MAX_DESCRIPTION) : "",
    ...timing,
    repeats: event.recurrence ? describeRecurrence(event.recurrence) : null,
    location: name || address ? { name, address } : null,
    imageUrl: safeImageUrl(details.image_url ?? event.image_url),
  };
}

function oneTimeEvent(event: ChmEvent): PublicEvent | null {
  const date = validDate(event.start_date);
  if (!date) return null;
  const endDate = shiftDate(date, { days: durationDays(event) });
  const startTime = event.schedule?.all_day ? null : validTime(event.schedule?.start_time);
  const endTime = startTime ? validTime(event.schedule?.end_time) : null;
  return toPublicEvent(event, { date, endDate, startTime, endTime }, event);
}

function nextOccurrence(event: ChmEvent, occurrence: ChmOccurrence): PublicEvent | null {
  const [startDate, startClock] = occurrence.start.split("T");
  const date = validDate(startDate);
  if (!date) return null;
  const [finishDate, finishClock] = (occurrence.end ?? "").split("T");
  const finish = validDate(finishDate);
  const endDate = finish && finish >= date ? finish : shiftDate(date, { days: durationDays(event) });
  const startTime = event.schedule?.all_day ? null : validTime(startClock);
  const endTime = startTime && finish === endDate ? validTime(finishClock) : null;
  return toPublicEvent(event, { date, endDate, startTime, endTime }, occurrence);
}

const sortKey = (event: PublicEvent) => `${event.date}T${event.startTime ?? "00:00"}`;

// ---------- ChMeetings ----------

async function getPage<T>(api: ChMeetings, params: { from: string; to: string; page: number; page_size: number },
  item: z.ZodType<T>, eventId?: number) {
  const response = await api.events(params, eventId);
  if (response.status !== 200) throw new UpstreamError(response.status, retryAfter(response.headers.get("Retry-After")));
  const body = await readBoundedJson(response, params.page_size === 1 ? 256_000 : 2_000_000);
  if (body.status !== 200) throw new Error("Unreadable calendar response");
  const { data, paging } = pageEnvelope.extend({ data: z.array(item).max(params.page_size) }).parse(body.data);
  const offset = (params.page - 1) * params.page_size;
  if (paging && (paging.page !== params.page || paging.page_size !== params.page_size ||
      data.length !== Math.min(params.page_size, paging.total_count - offset))) {
    throw new Error("Incomplete calendar response");
  }
  return { data, total: paging?.total_count, complete: paging ? offset + data.length === paging.total_count : data.length < params.page_size };
}

// Only events marked "public" in ChMeetings leave the Worker; members-only and internal events never do.
// Weekly repeating events are left off too.
export async function loadPublicEvents(api: ChMeetings, today: string): Promise<PublicEvent[]> {
  const to = shiftDate(today, { months: WINDOW_MONTHS });
  const listed: ChmEvent[] = [];
  let total: number | undefined;
  for (let page = 1; page <= MAX_PAGES; page++) {
    const { data, complete, total: reported } = await getPage(api, { from: today, to, page, page_size: PAGE_SIZE }, eventSchema);
    if (page > 1 && reported !== total) throw new Error("Calendar paging changed during refresh");
    total = reported;
    listed.push(...data);
    if (complete) break;
    if (page === MAX_PAGES || (total !== undefined && total > MAX_PAGES * PAGE_SIZE)) {
      throw new Error("Calendar exceeds the page limit");
    }
  }
  if (new Set(listed.map(({ id }) => id)).size !== listed.length) throw new Error("Overlapping calendar pages");

  const publicEvents = listed.filter((event) => event.visibility === "public" && !isWeekly(event.recurrence));
  const recurring = publicEvents.filter((event) => event.recurrence);
  if (recurring.length > MAX_RECURRING_LOOKUPS) throw new Error("Calendar exceeds the occurrence lookup limit");
  const repeating = await Promise.all(recurring.map(async (event) => {
    const { data: [occurrence] } = await getPage(api, { from: today, to, page: 1, page_size: 1 }, occurrenceSchema, event.id);
    return occurrence ? nextOccurrence(event, occurrence) : null;
  }));
  const oneTime = publicEvents.filter((event) => !event.recurrence).map(oneTimeEvent);

  return [...oneTime, ...repeating]
    .filter((event): event is PublicEvent => event !== null && event.endDate >= today && event.date <= to)
    .sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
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

async function writeCache(db: D1Database, body: string, fetchedAt: number): Promise<boolean> {
  try {
    await db
      .prepare("INSERT INTO api_cache (key, body, fetched_at) VALUES (?1, ?2, ?3) ON CONFLICT (key) DO UPDATE SET body = excluded.body, fetched_at = excluded.fetched_at")
      .bind(CACHE_KEY, body, fetchedAt)
      .run();
    return true;
  } catch (error) {
    console.error("Writing the events cache failed:", errorLabel(error));
    return false;
  }
}

// ---------- Refresh ----------

// EventsRefresh runs this for every isolate, so concurrent visitors share one set of ChMeetings calls.
// It rechecks the cache first because another caller may have just refreshed it. On failure it returns how long
// to wait before calling ChMeetings again, honoring Retry-After within bounds.
export async function refreshPublicEvents(env: EventsEnv, deps: EventsDeps = {}): Promise<RefreshResult> {
  const now = deps.now?.() ?? new Date();
  const cached = await readCache(env.DB);
  const age = cached ? now.getTime() - cached.fetched_at : Infinity;
  if (cached && age >= 0 && age < FRESH_FOR_MS) return { body: cached.body };
  if (!env.CHMEETINGS_API_KEY) {
    console.error("CHMEETINGS_API_KEY is not set.");
    return { body: null, retryAfterMs: RETRY_AFTER_FAILURE_MS };
  }
  try {
    const api = new ChMeetings(env.CHMEETINGS_API, env.CHMEETINGS_API_KEY, deps.fetcher);
    const events = await loadPublicEvents(api, churchToday(now));
    const body = JSON.stringify({ events, updatedAt: now.toISOString() } satisfies PublicEventsResponse);
    // Serve what was fetched, but without a cached copy the next callers would refresh again, so pause.
    return await writeCache(env.DB, body, now.getTime()) ? { body } : { body, retryAfterMs: RETRY_AFTER_FAILURE_MS };
  } catch (error) {
    console.error("Refreshing events from ChMeetings failed:", errorLabel(error));
    const requested = error instanceof UpstreamError ? error.retryAfterMs ?? 0 : 0;
    return { body: null, retryAfterMs: Math.min(Math.max(requested, RETRY_AFTER_FAILURE_MS), MAX_RETRY_AFTER_MS) };
  }
}

// ---------- Handler ----------

export async function handleEvents(request: Request, env: EventsEnv, deps: EventsDeps = {}): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return errorResponse(request, 405, "Method not allowed.", { Allow: "GET, HEAD" });
  }
  const now = deps.now?.() ?? new Date();
  const success = (body: string, cacheControl = BROWSER_CACHE) => jsonResponse(request, body, 200, { "Cache-Control": cacheControl });
  const unavailable = () => errorResponse(request, 503, "Events are unavailable right now.");

  const cached = await readCache(env.DB);
  const age = cached ? now.getTime() - cached.fetched_at : Infinity;
  if (cached && age >= 0 && age < FRESH_FOR_MS) return success(cached.body);
  // A formerly public event may have been canceled or made private since the last refresh.
  const fallback = () => cached && age >= 0 && age <= MAX_CACHE_AGE_MS ? success(cached.body, "no-store") : unavailable();

  try {
    const refresh = deps.refresh ?? (() => {
      if (!env.EVENTS_REFRESH) throw new Error("EVENTS_REFRESH is not bound");
      return env.EVENTS_REFRESH.getByName("public-events").refresh();
    });
    const body = await refresh();
    return body === null ? fallback() : success(body);
  } catch {
    return fallback();
  }
}