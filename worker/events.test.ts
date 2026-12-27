// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { describeRecurrence, handleEvents, htmlToText, refreshPublicEvents, safeImageUrl, type EventsDeps, type EventsEnv } from "./events";

// 9 PM on Dec 27 in Arlington, Texas, which is already Dec 28 in UTC.
const NOW = new Date("2026-12-28T03:00:00Z");
const IMAGE = "https://cdne-chmeetings-content.azureedge.net/events/anniversary.jpg";

type CacheRow = { body: string; fetched_at: number };

class FakeDb {
  row: CacheRow | null = null;
  writes = 0;
  prepare() {
    return {
      bind: (...values: unknown[]) => ({
        first: async () => this.row,
        run: async () => {
          this.writes++;
          this.row = { body: values[1] as string, fetched_at: values[2] as number };
          return {};
        },
      }),
    };
  }
}

const envWith = (db: FakeDb): EventsEnv => ({
  DB: db as unknown as D1Database, CHMEETINGS_API: "https://crm.example.org/api/v1/", CHMEETINGS_API_KEY: "test-key",
});

// Runs the shared refresh in-process; production routes it through the EventsRefresh Durable Object.
const serve = (request: Request, env: EventsEnv, deps: EventsDeps) =>
  handleEvents(request, env, { ...deps, refresh: async () => (await refreshPublicEvents(env, deps)).body });

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const upstreamEvents = [
  {
    id: 1,
    title: "20 Year Anniversary",
    description: "<p>Join us &amp; celebrate</p><p>Dinner<br>to follow</p><script>alert(1)</script>",
    start_date: "2027-01-07",
    schedule: { all_day: true, start_time: null, end_time: null, duration_days: 0 },
    recurrence: null,
    location: { name: "Fellowship Hall", formatted_address: "3806 Park Valley Ct, Arlington, TX 76017" },
    visibility: "public",
    image_url: IMAGE,
  },
  {
    id: 2,
    title: "Sunday Morning Worship",
    start_date: "2026-01-04",
    schedule: { all_day: false, start_time: "09:00:00", end_time: "11:00:00", duration_days: 0 },
    recurrence: { frequency: "weekly", interval: 1, weekly: { by_week_days: ["sunday"] } },
    visibility: "public",
    image_url: "https://evil.example/tracker.jpg",
  },
  { id: 3, title: "Leaders Meeting", start_date: "2027-01-10", schedule: { all_day: true }, recurrence: null, visibility: "members" },
  { id: 4, title: "Staff Planning", start_date: "2027-01-11", schedule: { all_day: true }, recurrence: null, visibility: "internal" },
  { id: 5, title: "Christmas Program", start_date: "2026-12-20", schedule: { all_day: true }, recurrence: null, visibility: "public" },
  { id: 6, title: "Tuesday Prayer", start_date: "2026-01-06", schedule: { all_day: false, start_time: "06:00:00" }, recurrence: { recurrence_pattern: "FREQ=WEEKLY;BYDAY=TU" }, visibility: "public" },
  {
    id: 7,
    title: "Prayer Breakfast",
    start_date: "2026-01-10",
    schedule: { all_day: false, start_time: "08:00:00", end_time: "10:00:00", duration_days: 0 },
    recurrence: { frequency: "monthly", interval: 1, monthly: { type: "by_day_position", by_set_positions: ["second"], by_week_day: "saturday" } },
    visibility: "public",
    image_url: "https://evil.example/tracker.jpg",
  },
];

function chmeetings(status = 200) {
  return vi.fn(async (url: string, _init: RequestInit) => {
    if (status !== 200) return json({ status_code: status }, status);
    const { pathname } = new URL(url);
    if (pathname === "/api/v1/events") return json({ data: upstreamEvents });
    if (pathname === "/api/v1/events/7/occurrences") return json({ data: [{ start: "2027-01-09T08:00:00", end: "2027-01-09T10:00:00" }] });
    return json({}, 404);
  });
}

const get = (method = "GET") => new Request("https://kqdm.test/api/events", { method });

describe("GET /api/events", () => {
  it("returns only public, upcoming, non-weekly events, with the next date of a repeating event", async () => {
    const db = new FakeDb();
    const fetcher = chmeetings();
    const response = await serve(get(), envWith(db), { fetcher, now: () => NOW });

    expect(response.status).toBe(200);
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    const body = (await response.json()) as { events: Array<Record<string, unknown>> };
    expect(body.events.map((event) => event.title)).toEqual(["20 Year Anniversary", "Prayer Breakfast"]);
    expect(body.events[0]).toMatchObject({
      date: "2027-01-07",
      endDate: "2027-01-07",
      startTime: null,
      description: "Join us & celebrate\nDinner\nto follow",
      location: { name: "Fellowship Hall", address: "3806 Park Valley Ct, Arlington, TX 76017" },
      imageUrl: `${IMAGE}?width=900&quality=80`,
    });
    expect(body.events[1]).toMatchObject({ date: "2027-01-09", startTime: "08:00", endTime: "10:00", repeats: "Repeats monthly on the second Saturday", imageUrl: null });
    expect(JSON.stringify(body)).not.toMatch(/Leaders Meeting|Staff Planning|Sunday Morning Worship|Tuesday Prayer|alert/);

    const paths = fetcher.mock.calls.map(([url]) => new URL(url).pathname);
    expect(paths).toEqual(["/api/v1/events", "/api/v1/events/7/occurrences"]);
    for (const [, options] of fetcher.mock.calls) expect(options.redirect).toBe("error");
    const [listUrl, init] = fetcher.mock.calls[0];
    expect(new URL(listUrl).origin).toBe("https://crm.example.org");
    const params = new URL(listUrl).searchParams;
    expect([params.get("from"), params.get("to")]).toEqual(["2026-12-27", "2027-06-27"]);
    expect(listUrl).not.toContain("test-key");
    expect((init.headers as Record<string, string>).apikey).toBe("test-key");
    expect(db.writes).toBe(1);
  });

  it("serves a fresh shared copy without calling ChMeetings", async () => {
    const db = new FakeDb();
    db.row = { body: JSON.stringify({ events: [], updatedAt: "cached" }), fetched_at: NOW.getTime() - 60_000 };
    const fetcher = chmeetings();
    const response = await serve(get(), envWith(db), { fetcher, now: () => NOW });

    expect(await response.json()).toEqual({ events: [], updatedAt: "cached" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("falls back to the last good copy when ChMeetings fails, and to 503 without one", async () => {
    const db = new FakeDb();
    db.row = { body: JSON.stringify({ events: [], updatedAt: "stale" }), fetched_at: NOW.getTime() - 60 * 60_000 };
    const stale = await serve(get(), envWith(db), { fetcher: chmeetings(429), now: () => NOW });
    expect(stale.status).toBe(200);
    expect(stale.headers.get("Cache-Control")).toBe("no-store");
    expect(await stale.json()).toEqual({ events: [], updatedAt: "stale" });

    const empty = await serve(get(), envWith(new FakeDb()), { fetcher: chmeetings(500), now: () => NOW });
    expect(empty.status).toBe(503);
    expect(empty.headers.get("Cache-Control")).toBe("no-store");
  });

  it.each([3_600_001, -1])("does not serve an out-of-bounds cache age (%i ms), even without an Events key", async (age) => {
    const db = new FakeDb();
    db.row = { body: JSON.stringify({ events: [{ title: "Removed event" }] }), fetched_at: NOW.getTime() - age };
    const env = envWith(db);
    for (const key of [env.CHMEETINGS_API_KEY, undefined]) {
      const response = await serve(get(), { ...env, CHMEETINGS_API_KEY: key }, { fetcher: chmeetings(503), now: () => NOW });
      expect(response.status).toBe(503);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      expect(await response.text()).not.toContain("Removed event");
    }
  });

  it("sorts the complete calendar across pages without silently dropping events after the first 50", async () => {
    const db = new FakeDb();
    const events = Array.from({ length: 100 }, (_, i) => ({ ...upstreamEvents[0], id: i + 1 }));
    const fetcher = async (url: string) => {
      const page = Number(new URL(url).searchParams.get("page"));
      return json({
        paging: { page, page_size: 100, total_count: 101 },
        data: page === 1 ? events : [{ ...events[0], id: 101, start_date: "2026-12-30" }],
      });
    };
    const response = await serve(get(), envWith(db), { fetcher, now: () => NOW });
    const { events: listed } = await response.json() as { events: { id: string }[] };
    expect(listed).toHaveLength(101);
    expect(listed[0].id).toBe("101");
    expect(db.writes).toBe(1);
  });

  it("does not cache partial lists when paging changes or calendar request limits are exceeded", async () => {
    const db = new FakeDb();
    const cached = { events: [{ title: "Complete calendar" }] };
    db.row = { body: JSON.stringify(cached), fetched_at: NOW.getTime() - 20 * 60_000 };
    for (const scenario of ["page limit", "unknown total", "changed total", "repeated event", "recurrence limit"]) {
      const fetcher = vi.fn(async (url: string) => {
        if (url.includes("/occurrences")) return json({ data: [] });
        if (scenario === "recurrence limit") return json({
          data: Array.from({ length: 21 }, (_, i) => ({ ...upstreamEvents[6], id: i + 1 })),
        });
        const page = Number(new URL(url).searchParams.get("page"));
        const offset = (page - 1) * 100;
        if (scenario === "unknown total") return json({
          data: Array.from({ length: 100 }, (_, i) => ({ ...upstreamEvents[0], id: offset + i + 1 })),
        });
        const total = scenario === "page limit" ? 501 : scenario === "changed total" && page === 1 ? 102 : 101;
        return json({
          paging: { page, page_size: 100, total_count: total },
          data: Array.from({ length: Math.min(100, total - offset) }, (_, i) =>
            ({ ...upstreamEvents[0], id: (scenario === "repeated event" ? 0 : offset) + i + 1 })),
        });
      });
      const response = await serve(get(), envWith(db), { fetcher, now: () => NOW });
      expect(await response.json(), scenario).toEqual(cached);
      expect(db.writes).toBe(0);
      expect(fetcher.mock.calls.length).toBeLessThanOrEqual(5);
    }
  });

  it("never replaces a good calendar with a malformed or failed HTTP 200 page", async () => {
    const db = new FakeDb();
    const cached = { events: [{ title: "Last good event" }], updatedAt: "cached" };
    db.row = { body: JSON.stringify(cached), fetched_at: NOW.getTime() - 60 * 60_000 };
    for (const body of [
      { data: null }, {}, { data: [{}] }, { status_code: "503", data: [] },
      { errors: ["upstream failure"], data: [] },
      { paging: { page: 1, page_size: 100, total_count: 1 }, data: [] },
    ]) {
      const response = await serve(get(), envWith(db), { now: () => NOW, fetcher: async () => json(body) });
      expect(await response.json()).toEqual(cached);
      expect(db.writes).toBe(0);
    }
    const fetcher = async (url: string) => json(url.includes("/occurrences")
      ? { status_code: 500, data: null } : { data: upstreamEvents });
    const stale = await serve(get(), envWith(db), { fetcher, now: () => NOW });
    expect(await stale.json()).toEqual(cached);
    expect(db.writes).toBe(0);
    const unavailable = await serve(get(), envWith(new FakeDb()), { fetcher, now: () => NOW });
    expect(unavailable.status).toBe(503);
    expect(unavailable.headers.get("Cache-Control")).toBe("no-store");

    const empty = await serve(get(), envWith(db), {
      now: () => NOW, fetcher: async () => json({ status_code: "200", errors: null, data: [] }),
    });
    expect(await empty.json()).toEqual({ events: [], updatedAt: NOW.toISOString() });
    expect(db.writes).toBe(1);
  });

  it("keeps the full length of a multi-day event that is still running", async () => {
    const fetcher = async () => json({ data: [{ ...upstreamEvents[0], start_date: "2027-01-01", schedule: { all_day: true, duration_days: 45 } }] });
    const response = await serve(get(), envWith(new FakeDb()), { fetcher, now: () => new Date("2027-02-10T18:00:00Z") });
    expect(await response.json()).toMatchObject({ events: [{ date: "2027-01-01", endDate: "2027-02-15" }] });
  });

  it("asks the shared refresh to wait after a failure, honoring a bounded Retry-After", async () => {
    const env = envWith(new FakeDb());
    for (const [header, expected] of [[null, 60_000], ["120", 120_000], ["5", 60_000], ["86400", 900_000]] as const) {
      const fetcher = async () => new Response("{}", { status: 429, headers: header ? { "Retry-After": header } : {} });
      expect(await refreshPublicEvents(env, { fetcher, now: () => NOW })).toEqual({ body: null, retryAfterMs: expected });
    }
  });

  it("pauses later refreshes when the fetched calendar cannot be cached, but still serves it", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const failing = { prepare: () => ({ bind: () => ({ first: async () => null, run: async () => { throw new Error("D1 unavailable"); } }) }) };
    const env = { ...envWith(new FakeDb()), DB: failing as unknown as D1Database };
    const result = await refreshPublicEvents(env, { fetcher: chmeetings(), now: () => NOW });
    expect(result.retryAfterMs).toBe(60_000);
    expect(JSON.parse(result.body ?? "")).toMatchObject({ events: [{ title: "20 Year Anniversary" }, { title: "Prayer Breakfast" }] });
  });

  it("clamps the six-month window and keeps only events overlapping it", async () => {
    const db = new FakeDb();
    const fetcher = vi.fn(async (url: string) => json({ data: url.includes("/occurrences")
      ? [{ start: "2027-07-01T09:00:00" }]
      : [
        { ...upstreamEvents[0], start_date: "2026-12-30", schedule: { duration_days: 2 } },
        { ...upstreamEvents[0], id: 2, start_date: "2027-06-30" },
        { ...upstreamEvents[0], id: 3, start_date: "2027-07-01" },
        upstreamEvents[6],
      ] }));
    const response = await serve(get(), envWith(db), {
      fetcher, now: () => new Date("2026-12-31T18:00:00Z"),
    });
    for (const [url] of fetcher.mock.calls) expect(new URL(url).searchParams.get("to")).toBe("2027-06-30");
    expect(await response.json()).toMatchObject({
      events: [{ date: "2026-12-30", endDate: "2027-01-01" }, { date: "2027-06-30" }],
    });
  });

  it("honors all-day schedules even if an occurrence supplies midnight timestamps", async () => {
    const fetcher = async (url: string) => json({ data: url.includes("/occurrences")
      ? [{ start: "2027-01-09T00:00:00", end: "2027-01-10T00:00:00" }]
      : [{ ...upstreamEvents[6], schedule: { all_day: true, duration_days: "1" } }] });
    const response = await serve(get(), envWith(new FakeDb()), { fetcher, now: () => NOW });
    expect(await response.json()).toMatchObject({
      events: [{ date: "2027-01-09", endDate: "2027-01-10", startTime: null, endTime: null }],
    });
  });

  it("uses an occurrence's own end date for overnight events and falls back to its schedule when absent", async () => {
    const fetcher = async (url: string) => {
      if (url.includes("/7/occurrences")) return json({ data: [{ start: "2026-12-26T23:00:00", end: "2026-12-27T01:30:00" }] });
      if (url.includes("/8/occurrences")) return json({ data: [{ start: "2026-12-27", end: null }] });
      return json({ data: [
        { ...upstreamEvents[6], schedule: { all_day: false } },
        { ...upstreamEvents[6], id: 8, schedule: { all_day: true, duration_days: 2 } },
      ] });
    };
    const response = await serve(get(), envWith(new FakeDb()), { fetcher, now: () => NOW });
    expect(await response.json()).toMatchObject({
      events: [
        { date: "2026-12-26", endDate: "2026-12-27", startTime: "23:00", endTime: "01:30" },
        { date: "2026-12-27", endDate: "2026-12-29", startTime: null, endTime: null },
      ],
    });
  });

  it("does not call ChMeetings when the API key is missing", async () => {
    const fetcher = chmeetings();
    const response = await serve(get(), { ...envWith(new FakeDb()), CHMEETINGS_API_KEY: undefined }, { fetcher, now: () => NOW });
    expect(response.status).toBe(503);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("allows only GET and HEAD", async () => {
    const response = await serve(get("POST"), envWith(new FakeDb()), { fetcher: chmeetings(), now: () => NOW });
    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("GET, HEAD");
  });
});

describe("htmlToText", () => {
  it("keeps web links as their addresses, drops other link schemes and never cuts an address in half", async () => {
    expect(htmlToText('<p>Sign up: <a href="https://example.org/register?a=1&amp;b=2" target="_blank">Register <b>here</b></a></p>'))
      .toBe("Sign up: Register here (https://example.org/register?a=1&b=2)");
    expect(htmlToText("<a href='https://example.org'>https://example.org</a> &lt;b&gt;")).toBe("https://example.org/ <b>");
    expect(htmlToText('<a href="javascript:alert(1)">Click</a> <a href="mailto:x@example.org">Email</a>')).toBe("Click Email");
    const description = `<p>${"Join us. ".repeat(40)}<a href="https://example.org/${"r".repeat(400)}">Register</a></p>`;
    const event = { ...upstreamEvents[0], description };
    const response = await serve(get(), envWith(new FakeDb()), { fetcher: async () => json({ data: [event] }), now: () => NOW });
    const { events: [{ description: text }] } = await response.json() as { events: { description: string }[] };
    expect(text.length).toBeLessThanOrEqual(600);
    expect(text).toMatch(/…$/);
    expect(text).not.toMatch(/https?:\/\/\S*…$/);
  });
});

describe("describeRecurrence", () => {
  it("describes repeating patterns in plain words", () => {
    expect(describeRecurrence({ frequency: "daily", interval: "2" })).toBe("Repeats every 2 days");
    expect(describeRecurrence({ frequency: "monthly", interval: 1, monthly: { type: "by_day_position", by_set_positions: ["second", "fourth"], by_week_day: "saturday" } })).toBe("Repeats monthly on the second and fourth Saturday");
    expect(describeRecurrence({ frequency: "monthly", interval: 1, monthly: { type: "by_date", by_month_day: 15 } })).toBe("Repeats monthly on day 15");
    expect(describeRecurrence({ frequency: null })).toBe("Repeats");
  });
});

describe("safeImageUrl", () => {
  it("only allows HTTPS images from the ChMeetings CDN", () => {
    expect(safeImageUrl("http://cdne-chmeetings-content.azureedge.net/a.jpg")).toBeNull();
    expect(safeImageUrl("https://cdne-chmeetings-content.azureedge.net.evil.example/a.jpg")).toBeNull();
    expect(safeImageUrl("javascript:alert(1)")).toBeNull();
  });
});
