// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { handleIdentity } from "./handler";
import { readBoundedJson } from "../_shared/contact-request";

const credentials = { token: "a".repeat(64), peopleKey: "test-people-only" };
const person = { firstName: " Ana ", lastName: " Rivera ", email: " Visitor+1@Example.org ", phone: "" };
const email = "visitor+1@example.org";
const claim = `${"c".repeat(64)}.${crypto.randomUUID()}`;
const request = (fields: object, token = credentials.token) => new Request("https://processor.example/submit-contact", {
  method: "POST",
  headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "X-Contact-Create-Claim": claim },
  body: JSON.stringify(fields),
});
const page = (emails: string[], number = 1, total = emails.length) => ({
  status_code: "200", errors: null, paging: { page: String(number), page_size: 25, total_count: String(total) },
  data: emails.map((email, index) => ({ id: (number - 1) * 25 + index + 1, email })),
});
const people = () => vi.fn<(url: URL, options: RequestInit) => Promise<Response>>();

afterEach(() => vi.restoreAllMocks());

describe("private contact processor", () => {
  it("rejects direct calls before reading the body and cannot be enabled by missing secrets", async () => {
    const api = people();
    for (const token of ["", "b".repeat(64)]) {
      const req = request(person, token);
      const response = await handleIdentity(req, credentials, api);
      expect(response.status).toBe(401);
      expect(response.headers.has("Access-Control-Allow-Origin")).toBe(false);
      expect(req.bodyUsed).toBe(false);
    }
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await handleIdentity(request(person), { ...credentials, token: undefined }, api)).status).toBe(503);
    expect((await handleIdentity(request(person), { ...credentials, peopleKey: "" }, api)).status).toBe(503);
    expect(api).not.toHaveBeenCalled();
  });

  it("independently validates identity and refuses message content or any extra fields", async () => {
    const api = people();
    for (const change of [{ firstName: " " }, { lastName: "" }, { email: "bad" }, { phone: "123\n" }, { message: "private" }, { interests: ["Giving"] }]) {
      expect((await handleIdentity(request({ ...person, ...change }), credentials, api)).status).toBe(400);
    }
    expect((await handleIdentity(request({ ...person, firstName: "李".repeat(10_001) }), credentials, api)).status).toBe(413);
    expect(api).not.toHaveBeenCalled();
  });

  it("reconciles using only a validated address and cannot create a profile in lookup-only mode", async () => {
    const api = people().mockResolvedValueOnce(Response.json(page([`other.${email}`])));
    const lookup = { lookupOnly: true, email: person.email };
    for (const fields of [{ ...person, lookupOnly: true }, { ...lookup, email: "invalid" }, { ...lookup, message: "private" }]) {
      expect((await handleIdentity(request(fields), credentials, api)).status).toBe(400);
    }
    const missing = await handleIdentity(request(lookup), credentials, api);
    expect(missing.status).toBe(404);
    expect(api).toHaveBeenCalledOnce();
    expect(api.mock.calls[0][0].searchParams.get("email")).toBe(email);
    expect(api.mock.calls[0][1].method).toBe("GET");
  });

  it("leaves an exact normalized match on a later page untouched", async () => {
    const api = people()
      .mockResolvedValueOnce(Response.json(page(Array.from({ length: 25 }, (_, i) => `${i}${email}`), 1, 26)))
      .mockResolvedValueOnce(Response.json(page([` ${email.toUpperCase()} `], 2, 26)));
    const response = await handleIdentity(request(person), credentials, api);
    expect(response.status).toBe(204);
    expect(response.body).toBeNull();
    expect(api).toHaveBeenCalledTimes(2);
    expect(api.mock.calls[0][0].searchParams.get("page")).toBe("1");
    expect(api.mock.calls[1][0].searchParams.get("page")).toBe("2");
    for (const [url, options] of api.mock.calls) {
      expect(url.searchParams.get("email")).toBe(email);
      expect(options).toMatchObject({ method: "GET", redirect: "error", headers: { apikey: credentials.peopleKey } });
    }
  });

  it.each(["", "+1 (555) 0100"])("creates only an unsubscribed profile for a substring non-match, phone '%s'", async (phone) => {
    const api = people()
      .mockResolvedValueOnce(Response.json(page([`other.${email}`])))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(null, { status: 201 }));
    const response = await handleIdentity(request({ ...person, phone }), credentials, api);
    expect(response.status).toBe(204);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const [gate, authorization] = api.mock.calls[1];
    expect(gate.href).toBe("https://kqdm.christine-james.workers.dev/api/contact/claim");
    expect(authorization.headers).toEqual({ Authorization: `Bearer ${claim}` });
    expect(authorization.body).toBeUndefined();
    expect(authorization.redirect).toBe("error");
    const [url, options] = api.mock.calls[2];
    expect(url.href).toBe("https://api.chmeetings.com/api/v1/people");
    expect(options).toMatchObject({ method: "POST", redirect: "error", headers: { apikey: credentials.peopleKey } });
    expect(JSON.parse(String(options.body))).toEqual({
      first_name: "Ana", last_name: "Rivera", email, ...(phone ? { mobile: phone } : {}),
      do_not_email: true, do_not_text: true,
    });
  });

  it("requires a one-time grant from the address gate before creating a person", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const missing = request(person);
    missing.headers.delete("X-Contact-Create-Claim");
    const api = people().mockImplementation(async () => Response.json(page([])));
    expect((await handleIdentity(missing, credentials, api)).status).toBe(400);
    expect(api).not.toHaveBeenCalled();
    api.mockResolvedValueOnce(Response.json(page([]))).mockResolvedValueOnce(new Response(null, { status: 403 }));
    expect((await handleIdentity(request(person), credentials, api)).status).toBe(502);
    expect(api).toHaveBeenCalledTimes(2);
    expect(api.mock.calls[1][0].pathname).toBe("/api/contact/claim");
  });

  it("does not create a person on failed, ambiguous, truncated or inconsistent lookup", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const response of [
      new Response("private", { status: 429 }),
      Response.json({ ...page([]), errors: ["private"] }),
      Response.json({ ...page([]), status_code: 403 }),
      Response.json({ ...page([]), data: null }),
      Response.json({ data: [] }),
      Response.json(page([], 2)),
      Response.json(page([], 1, 25)),
      Response.json({ ...page([email]), data: [{ id: 1, email: null }] }),
      Response.json(page(["unrelated@example.org"])),
    ]) {
      const api = people().mockResolvedValueOnce(response);
      const result = await handleIdentity(request(person), credentials, api);
      expect(result.status).toBe(502);
      expect(result.body).toBeNull();
      expect(api).toHaveBeenCalledTimes(1);
    }
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/private|visitor|test-people-only/i);
  });

  it("does not treat overlapping pages as a complete absence of the visitor", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const first = page(Array.from({ length: 25 }, (_, i) => `${i}${email}`), 1, 26);
    const api = people().mockResolvedValueOnce(Response.json(first))
      .mockResolvedValueOnce(Response.json({ ...page([], 2, 26), data: first.data.slice(-1) }));
    expect((await handleIdentity(request(person), credentials, api)).status).toBe(502);
    expect(api).toHaveBeenCalledTimes(2);
  });

  it("bounds pagination and fails closed if the API cannot confirm creation", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const tooMany = people().mockImplementation(async (url) => Response.json(
      page(Array(25).fill(`other.${email}`), Number(url.searchParams.get("page")), 126),
    ));
    expect((await handleIdentity(request(person), credentials, tooMany)).status).toBe(502);
    expect(tooMany).toHaveBeenCalledTimes(5);
    const failed = people().mockResolvedValueOnce(Response.json(page([])))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(null, { status: 403 }));
    expect((await handleIdentity(request(person), credentials, failed)).status).toBe(502);
    expect(failed).toHaveBeenCalledTimes(3);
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
