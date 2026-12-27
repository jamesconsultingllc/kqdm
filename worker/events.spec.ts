import { env, exports } from "cloudflare:workers";
import { reset } from "cloudflare:test";
import { afterEach, expect, it, vi } from "vitest";

afterEach(async () => {
  vi.restoreAllMocks();
  await reset();
});

it("shares one ChMeetings refresh across overlapping Events requests and then serves the cache", async () => {
  await env.DB.exec("CREATE TABLE IF NOT EXISTS api_cache (key TEXT PRIMARY KEY, body TEXT NOT NULL, fetched_at INTEGER NOT NULL)");
  let release!: () => void;
  const ready = new Promise<void>((resolve) => { release = resolve; });
  const upstream = vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
    expect(new URL(String(url)).pathname).toBe("/testing/v1/events");
    await ready;
    return Response.json({ data: [] });
  });

  const requests = Array.from({ length: 3 }, () => exports.default.fetch("https://www.kqdm.org/api/events"));
  await vi.waitFor(() => expect(upstream).toHaveBeenCalled());
  release();
  for (const response of await Promise.all(requests)) {
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ events: [] });
  }
  expect(upstream).toHaveBeenCalledOnce();

  expect((await exports.default.fetch("https://www.kqdm.org/api/events")).status).toBe(200);
  expect(upstream).toHaveBeenCalledOnce();
});

it("pauses refreshes after ChMeetings throttles instead of retrying on every request", async () => {
  await env.DB.exec("CREATE TABLE IF NOT EXISTS api_cache (key TEXT PRIMARY KEY, body TEXT NOT NULL, fetched_at INTEGER NOT NULL)");
  vi.spyOn(console, "error").mockImplementation(() => {});
  const upstream = vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
    new Response("{}", { status: 429, headers: { "Retry-After": "120" } }));
  for (let i = 0; i < 3; i++) {
    expect((await exports.default.fetch("https://www.kqdm.org/api/events")).status).toBe(503);
  }
  expect(upstream).toHaveBeenCalledOnce();
});
