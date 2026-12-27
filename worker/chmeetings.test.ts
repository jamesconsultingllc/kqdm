// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { ChMeetings } from "./chmeetings";
import { readBoundedJson } from "./json";

const base = "https://crm.example.org/api/v1/";
const person = { firstName: "Ana", lastName: "Rivera", email: "visitor+1@example.org", phone: "" };
const email = person.email;
const page = (emails: string[], number = 1, total = emails.length) => Response.json({
  status_code: "200", errors: null, paging: { page: String(number), page_size: 25, total_count: String(total) },
  data: emails.map((address, index) => ({ id: (number - 1) * 25 + index + 1, email: address })),
});
function client() {
  const fetcher = vi.fn<(url: string, options: RequestInit) => Promise<Response>>();
  return { fetcher, api: new ChMeetings(base, "test-key", fetcher) };
}
const lookup = (api: ChMeetings) => api.hasPerson(email, AbortSignal.timeout(1_000));

describe("ChMeetings client", () => {
  it("only accepts an HTTPS base URL without credentials, query or fragment, and a key", () => {
    for (const url of ["http://crm.example.org", "https://user@crm.example.org", "https://crm.example.org/?id=1", "https://crm.example.org/#x", "not a url"]) {
      expect(() => new ChMeetings(url, "test-key")).toThrow();
    }
    expect(() => new ChMeetings(base, " ")).toThrow();
  });

  it("adds each path to the configured base and sends the same key on every call", async () => {
    const { api, fetcher } = client();
    fetcher.mockImplementation(async () => new Response(null, { status: 201 }));
    await api.events({ from: "2027-01-01", to: "2027-06-01", page: 1, page_size: 100 });
    await api.events({ from: "2027-01-01", to: "2027-06-01", page: 1, page_size: 1 }, 7);
    await api.createPerson(person, AbortSignal.timeout(1_000));
    expect(fetcher.mock.calls.map(([url]) => new URL(url).pathname)).toEqual([
      "/api/v1/events", "/api/v1/events/7/occurrences", "/api/v1/people",
    ]);
    for (const [, options] of fetcher.mock.calls) {
      expect(options).toMatchObject({ redirect: "error", headers: { apikey: "test-key" } });
    }
  });

  it("finds an exact normalized match on a later page", async () => {
    const { api, fetcher } = client();
    fetcher.mockImplementationOnce(async () => page(Array.from({ length: 25 }, (_, i) => `${i}${email}`), 1, 26))
      .mockImplementationOnce(async () => page([` ${email.toUpperCase()} `], 2, 26));
    expect(await lookup(api)).toBe(true);
    expect(fetcher.mock.calls.map(([url]) => new URL(url).searchParams.get("page"))).toEqual(["1", "2"]);
    for (const [url, options] of fetcher.mock.calls) {
      expect(new URL(url).searchParams.get("email")).toBe(email);
      expect(options.method).toBe("GET");
    }
  });

  it("reports a complete lookup with only substring matches as absent", async () => {
    const { api, fetcher } = client();
    fetcher.mockImplementationOnce(async () => page([`other.${email}`]));
    expect(await lookup(api)).toBe(false);
  });

  it("throws on failed, ambiguous, truncated, inconsistent or unbounded lookups", async () => {
    for (const response of [
      () => new Response("private", { status: 429 }),
      async () => Response.json({ status_code: 200, errors: ["private"], data: [], paging: { page: 1, page_size: 25, total_count: 0 } }),
      async () => Response.json({ status_code: 403, data: [], paging: { page: 1, page_size: 25, total_count: 0 } }),
      async () => Response.json({ data: [] }),
      () => page([], 2),
      () => page([], 1, 25),
      () => page(["unrelated@example.org"]),
    ]) {
      const { api, fetcher } = client();
      fetcher.mockImplementationOnce(async () => response());
      await expect(lookup(api)).rejects.toThrow();
      expect(fetcher).toHaveBeenCalledOnce();
    }
    const overlapping = client();
    const first = Array.from({ length: 25 }, (_, i) => `${i}${email}`);
    overlapping.fetcher.mockImplementationOnce(async () => page(first, 1, 26))
      .mockImplementationOnce(async () => Response.json({
        status_code: 200, paging: { page: 2, page_size: 25, total_count: 26 }, data: [{ id: 25, email: first[24] }],
      }));
    await expect(lookup(overlapping.api)).rejects.toThrow();
    const tooMany = client();
    tooMany.fetcher.mockImplementation(async (url) => page(Array(25).fill(`other.${email}`), Number(new URL(url).searchParams.get("page")), 126));
    await expect(lookup(tooMany.api)).rejects.toThrow();
    expect(tooMany.fetcher).toHaveBeenCalledTimes(5);
  });

  it.each(["", "+1 (555) 0100"])("creates only an unsubscribed profile with identity fields, phone '%s'", async (phone) => {
    const { api, fetcher } = client();
    fetcher.mockImplementationOnce(async () => new Response(null, { status: 201 }));
    expect(await api.createPerson({ ...person, phone }, AbortSignal.timeout(1_000))).toBe("created");
    const [, options] = fetcher.mock.calls[0];
    expect(options.method).toBe("POST");
    expect(JSON.parse(String(options.body))).toEqual({
      first_name: "Ana", last_name: "Rivera", email, ...(phone ? { mobile: phone } : {}), do_not_email: true, do_not_text: true,
    });
  });

  it("treats only documented rejections as definitely not created", async () => {
    for (const [status, result] of [[400, "rejected"], [403, "rejected"], [429, "rejected"], [200, "unknown"], [500, "unknown"]] as const) {
      const { api, fetcher } = client();
      fetcher.mockImplementationOnce(async () => new Response(null, { status }));
      expect(await api.createPerson(person, AbortSignal.timeout(1_000))).toBe(result);
    }
  });
});
describe("bounded JSON", () => {
  it("refuses malformed JSON and malformed UTF-8 instead of replacing invalid characters", async () => {
    for (const value of ["{", new Uint8Array([0x22, 0xff, 0x22])]) {
      const result = await readBoundedJson(new Response(value, { headers: { "Content-Type": "application/json" } }));
      expect(result.status).toBe(400);
    }
  });

  it("accepts exactly 30,000 UTF-8 bytes, including a character split across chunks", async () => {
    const bytes = new TextEncoder().encode(JSON.stringify("é".repeat(14_999)));
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(bytes.slice(0, 2));
        controller.enqueue(bytes.slice(2));
        controller.close();
      },
    });
    const result = await readBoundedJson(new Response(stream, { headers: { "Content-Type": "application/json; charset=utf-8" } }));
    expect(result).toEqual({ status: 200, data: "é".repeat(14_999) });
  });

  it("cancels as soon as a chunk crosses the byte limit even if Content-Length understates it", async () => {
    const cancel = vi.fn();
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(29_999));
        controller.enqueue(new Uint8Array(2));
      },
      cancel,
    });
    const result = await readBoundedJson(new Response(stream, { headers: { "Content-Type": "application/json", "Content-Length": "20" } }));
    expect(result.status).toBe(413);
    expect(cancel).toHaveBeenCalledOnce();
  });
});
