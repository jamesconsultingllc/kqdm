import { env, exports } from "cloudflare:workers";
import { abortAllDurableObjects, evictDurableObject, listDurableObjectIds, reset, runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { afterEach, describe, expect, it, vi } from "vitest";
import { handleIdentity } from "../supabase/functions/submit-contact/handler";
import { handleContact } from "./contact";

const origin = "https://www.kqdm.org";
const claimUrl = "https://kqdm.christine-james.workers.dev/api/contact/claim";
const identity = { firstName: "Ana", lastName: "Rivera", email: "visitor@example.org", phone: "" };
const token = "synthetic-contact-response";
const form = { ...identity, interests: ["Prayer Request"], message: "Private message" };
const siteverify = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const verified = { success: true, hostname: "www.kqdm.org", action: "contact", "error-codes": [] };
const headers = { "Content-Type": "application/json", Origin: origin, "CF-Connecting-IP": "192.0.2.10" };
const post = (data: object = form, overrides: Record<string, string> = {}, site = origin) =>
  new Request(`${site}/api/contact`, {
    method: "POST", headers: { ...headers, ...overrides },
    body: JSON.stringify({ "cf-turnstile-response": crypto.randomUUID(), ...data }),
  });
const matched = () => new Response(null, { status: 204, headers: { "X-Contact-Profile-Write": "none" } });

function services() {
  const send = vi.fn<(message: EmailMessage | EmailMessageBuilder) => Promise<EmailSendResult>>()
    .mockResolvedValue({ messageId: "accepted" });
  const redeemed = new Set<string>();
  const verify = vi.fn<typeof fetch>().mockImplementation(async (url, init) => {
    const proof = new URLSearchParams(await new Request(url, init).text()).get("response");
    if (!proof || redeemed.has(proof)) return Response.json({ success: false, "error-codes": ["timeout-or-duplicate"] });
    redeemed.add(proof);
    return Response.json(verified);
  });
  const processor = vi.fn<typeof fetch>().mockImplementation(async () => matched());
  vi.spyOn(globalThis, "fetch").mockImplementation((url, init) => {
    if (String(url) === siteverify) return verify(url, init);
    if (String(url).endsWith("/functions/v1/submit-contact")) return processor(url, init);
    throw new Error("Unexpected contact service");
  });
  const submit = (request: Request) => handleContact(request, { ...env, EMAIL: { send } });
  return { verify, processor, send, submit };
}

const page = (data: { id: number; email: string }[]) => Response.json({
  status_code: 200, errors: [], data, paging: { page: 1, page_size: 25, total_count: data.length },
});

function withPrivateProcessor() {
  const service = services();
  const people = vi.fn<(url: URL, options: RequestInit) => Promise<Response>>();
  const claim = vi.fn((url: URL, init: RequestInit) => exports.default.fetch(new Request(url, init)));
  const process = (request: Request) => handleIdentity(request, {
    token: env.CONTACT_PROCESSOR_TOKEN, peopleKey: "test-people-only",
  }, (url, options) => url.href === claimUrl ? claim(url, options) : people(url, options));
  service.processor.mockImplementation((url, init) => process(new Request(url, init)));
  return { ...service, people, claim, process };
}

afterEach(async () => {
  vi.restoreAllMocks();
  await reset();
});

describe("POST /api/contact", () => {
  it("blocks cross-origin, preview and malformed submissions without touching external services", async () => {
    const { verify, processor, send, submit } = services();
    const preview = "https://pr-kqdm.example.org";
    expect((await exports.default.fetch(`${origin}/api/contact`)).headers.get("Allow")).toBe("POST");
    expect((await submit(post(form, { Origin: preview }))).status).toBe(403);
    expect((await submit(post(form, { Origin: preview }, preview))).status).toBe(503);
    expect((await submit(post(form, { "Content-Type": "text/plain" }))).status).toBe(415);
    expect((await submit(post({ ...form, message: "李".repeat(10_001) }))).status).toBe(413);
    for (const change of [{ firstName: "" }, { lastName: "" }, { interests: ["Other"] }, { email: "bad" }, { message: "" }, { to: "other@example.org" }, { lookupOnly: true }]) {
      expect((await submit(post({ ...form, ...change }))).status).toBe(400);
    }
    expect(verify).not.toHaveBeenCalled();
    expect(processor).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it("discards honeypots with the same public success and no side effects", async () => {
    const { verify, processor, send, submit } = services();
    const ids = async () => (await listDurableObjectIds(env.CONTACT_GATE)).map(String).sort();
    const before = await ids();
    const result = await submit(post({ ...form, email: "trap@example.org", trap: "filled", "cf-turnstile-response": undefined }, { "CF-Connecting-IP": "192.0.2.99" }));
    expect(result.status).toBe(200);
    expect(await result.json()).toEqual({ ok: true });
    expect(await ids()).toEqual(before);
    expect(verify).not.toHaveBeenCalled();
    expect(processor).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it("rejects missing or invalid proof and incomplete Turnstile configuration before external calls", async () => {
    const { verify, processor, send, submit } = services();
    for (const proof of [undefined, null, 42, [], {}, "", "  ", "x".repeat(2049)]) {
      expect((await submit(post({ ...form, "cf-turnstile-response": proof }))).status).toBe(403);
    }
    expect((await handleContact(post(), { ...env, EMAIL: { send }, TURNSTILE_SECRET: " " })).status).toBe(503);
    const unconfigured = "https://kqdm.christine-james.workers.dev";
    expect((await submit(post(form, { Origin: unconfigured }, unconfigured))).status).toBe(503);
    expect(verify).not.toHaveBeenCalled();
    expect(processor).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it("checks Cloudflare test keys only on loopback and never turns a test result into delivery", async () => {
    const { verify, processor, send, submit } = services();
    const dummy = { success: true, hostname: "example.com", "error-codes": [] };
    const testConfig = { ...env, EMAIL: { send }, TURNSTILE_SECRET: `1x${"0".repeat(31)}AA` };
    const local = (site = "http://localhost:8080") =>
      post({ ...form, "cf-turnstile-response": "XXXX.DUMMY.TOKEN.XXXX" }, { Origin: site }, site);
    expect((await submit(local())).status).toBe(503);
    expect((await handleContact(post(), testConfig)).status).toBe(503);
    expect((await handleContact(local("https://preview.example.org"), testConfig)).status).toBe(503);
    expect(verify).not.toHaveBeenCalled();

    verify.mockImplementationOnce(async () => Response.json(dummy))
      .mockImplementationOnce(async () => Response.json({ success: false, "error-codes": ["timeout-or-duplicate"] }))
      .mockImplementationOnce(async () => Response.json(dummy));
    const checked = await handleContact(local(), {
      ...testConfig, CONTACT_PROCESSOR_TOKEN: "", CONTACT_GATE_KEY: "", CONTACT_SEND_TO: "",
    });
    expect(checked.status).toBe(200);
    expect(await checked.json()).toEqual({ testVerified: true });
    expect((await handleContact(local("http://127.0.0.1:8787"), testConfig)).status).toBe(403);
    expect((await submit(post())).status).toBe(403);
    expect(verify).toHaveBeenCalledTimes(3);
    expect(processor).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it("fails closed on unverifiable responses without consuming the visitor's admission budget", async () => {
    const { verify, processor, send, submit } = services();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const result of [
      { ...verified, success: false }, { ...verified, success: "true" }, { ...verified, action: "login" },
      { ...verified, action: undefined }, { ...verified, hostname: "kqdm.org" }, { ...verified, hostname: "localhost" },
      { ...verified, hostname: undefined }, { ...verified, "error-codes": ["timeout-or-duplicate"] },
    ]) {
      verify.mockImplementationOnce(async () => Response.json(result));
      expect((await submit(post())).status).toBe(403);
    }
    verify.mockImplementationOnce(async () => Response.json(verified, { status: 503 }))
      .mockImplementationOnce(async () => new Response("{", { headers: { "Content-Type": "application/json" } }))
      .mockImplementationOnce(async () => Response.json({ success: false, "error-codes": ["internal-error"] }))
      .mockImplementationOnce(async () => { throw new DOMException(`${token} ${env.TURNSTILE_SECRET}`, "TimeoutError"); });
    for (let i = 0; i < 4; i++) expect((await submit(post())).status).toBe(503);
    expect(processor).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
    expect(JSON.stringify(log.mock.calls)).not.toContain(token);
    expect(JSON.stringify(log.mock.calls)).not.toContain(env.TURNSTILE_SECRET);
    expect((await submit(post({ ...form, "cf-turnstile-response": "x".repeat(2048) }))).status).toBe(200);
  });

  it("forwards only normalized identity and sends a plain text message only to the configured inbox", async () => {
    const { verify, processor, send, submit } = services();
    const result = await submit(post({ ...form, email: " Visitor@EXAMPLE.org ", firstName: " Ana ", "cf-turnstile-response": token }));
    expect(result.status).toBe(200);
    expect(result.headers.get("Cache-Control")).toBe("no-store");
    expect(await result.json()).toEqual({ ok: true });
    expect(verify).toHaveBeenCalledOnce();
    const verification = new Request(...verify.mock.calls[0]);
    expect(verification.url).toBe(siteverify);
    expect(verification.method).toBe("POST");
    expect(verification.redirect).toBe("error");
    expect(verification.headers.get("Content-Type")).toMatch(/^application\/x-www-form-urlencoded/);
    expect(Object.fromEntries(new URLSearchParams(await verification.text()))).toEqual({
      secret: env.TURNSTILE_SECRET, response: token, remoteip: headers["CF-Connecting-IP"],
    });
    expect(processor).toHaveBeenCalledOnce();
    const [url, options] = processor.mock.calls[0];
    expect(String(url)).toMatch(/^https:\/\/[^/]+\/functions\/v1\/submit-contact$/);
    expect(options).toMatchObject({ method: "POST", redirect: "error" });
    expect(new Headers(options?.headers).get("Authorization")).toBe(`Bearer ${env.CONTACT_PROCESSOR_TOKEN}`);
    expect(JSON.parse(String(options?.body))).toEqual(identity);
    expect(send).toHaveBeenCalledExactlyOnceWith({
      from: { name: "KQDM Website", email: "website@notify.kqdm.org" },
      to: env.CONTACT_SEND_TO, replyTo: identity.email, subject: "New ministry contact message",
      text: expect.stringContaining("Interested In: Prayer Request\n\nPrivate message"),
    });
    expect(JSON.stringify(send.mock.calls)).not.toContain(token);

    expect((await submit(post({ ...form, "cf-turnstile-response": token }))).status).toBe(403);
    expect(verify).toHaveBeenCalledTimes(2);
    expect(processor).toHaveBeenCalledOnce();
    expect(send).toHaveBeenCalledOnce();
  });

  it("rejects a missing or invalid recipient before profile lookup or delivery without disclosing the setting", async () => {
    const { verify, processor, send } = services();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const config = { ...env, EMAIL: { send } };
    Reflect.deleteProperty(config, "CONTACT_SEND_TO");
    expect((await handleContact(post(), config)).status).toBe(503);
    for (const value of ["", "  ", "invalid", "one@example.org,two@example.org", "one@example.org\r\nBcc: two@example.org"]) {
      const response = await handleContact(post(), { ...config, CONTACT_SEND_TO: value });
      expect(response.status).toBe(503);
      expect(await response.text()).not.toContain("@example.org");
    }
    expect(JSON.stringify(log.mock.calls)).not.toContain("@example.org");
    expect(verify).not.toHaveBeenCalled();
    expect(processor).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it("fails closed on missing configuration, rejected processing or unacknowledged mail, and allows retry", async () => {
    const { processor, send, submit } = services();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const missing = await handleContact(post(), { ...env, EMAIL: { send }, CONTACT_PROCESSOR_TOKEN: "" });
    expect(missing.status).toBe(503);
    expect((await handleContact(post(), { ...env, EMAIL: { send }, CONTACT_GATE_KEY: "" })).status).toBe(503);
    expect((await submit(post(form, { "CF-Connecting-IP": "" }))).status).toBe(503);
    expect(processor).not.toHaveBeenCalled();
    processor.mockResolvedValueOnce(Response.json({ ok: true }));
    expect((await submit(post())).status).toBe(503);
    expect(send).not.toHaveBeenCalled();
    send.mockRejectedValueOnce(new Error("Private message")).mockResolvedValueOnce({ messageId: "" });
    const failure = await submit(post());
    expect(failure.status).toBe(503);
    expect(await failure.text()).not.toMatch(/private|visitor|profile|chmeetings/i);
    expect((await submit(post())).status).toBe(503);
    expect((await submit(post())).status).toBe(200);
    expect(processor).toHaveBeenCalledTimes(4);
    expect(send).toHaveBeenCalledTimes(3);
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/Private message|visitor|192\.0\.2/);
  });

  it("rechecks the private processor on mail retry without creating or updating the same person twice", async () => {
    const { people, send, submit } = withPrivateProcessor();
    people.mockImplementationOnce(async () => page([]))
      .mockImplementationOnce(async () => new Response(null, { status: 201 }))
      .mockImplementationOnce(async () => page([{ id: 1, email: identity.email }]));
    send.mockRejectedValueOnce(new Error("Mail temporarily unavailable"));

    const original = { ...form, "cf-turnstile-response": token };
    expect((await submit(post(original))).status).toBe(503);
    expect(people.mock.calls.map(([, options]) => options.method)).toEqual(["GET", "POST"]);
    expect((await submit(post(original))).status).toBe(403);
    expect(people).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenCalledOnce();
    expect((await submit(post({ ...form, email: identity.email.toUpperCase() }))).status).toBe(200);
    expect(people.mock.calls.map(([, options]) => options.method)).toEqual(["GET", "POST", "GET"]);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("allows a fresh attempt when the first request never reaches the processor and rejects its late claim", async () => {
    const { people, processor, claim, send, submit } = withPrivateProcessor();
    processor.mockRejectedValueOnce(new Error("Disconnected before delivery"));
    expect((await submit(post())).status).toBe(503);
    expect(people).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
    const stale = new Headers(processor.mock.calls[0][1]?.headers).get("X-Contact-Create-Claim");
    expect(stale).toBeTruthy();
    const denied: number[] = [];
    claim.mockImplementationOnce(async (url, init) => {
      const late = await exports.default.fetch(claimUrl, { method: "POST", headers: { Authorization: `Bearer ${stale}` } });
      denied.push(late.status);
      const permission = await exports.default.fetch(new Request(url, init));
      denied.push((await exports.default.fetch(new Request(url, init))).status);
      return permission;
    });
    people.mockImplementationOnce(async () => page([]))
      .mockImplementationOnce(async () => new Response(null, { status: 201 }));
    expect((await submit(post())).status).toBe(200);
    expect(people.mock.calls.map(([, options]) => options.method)).toEqual(["GET", "POST"]);
    expect(send).toHaveBeenCalledOnce();
    expect(denied).toEqual([403, 403]);
    expect(claim).toHaveBeenCalledOnce();
    expect((await exports.default.fetch(claimUrl, { method: "POST" })).status).toBe(403);
  });

  it.each(["timeout", "upstream error", "lost processor response"])("only looks up a pending profile after %s", async (failure) => {
    const { people, processor, send, submit, process } = withPrivateProcessor();
    let visible = false;
    people.mockImplementation(async (_, { method }) => {
      if (method === "GET") return page(visible ? [{ id: 1, email: identity.email }] : []);
      if (failure === "timeout") throw new DOMException("Timed out", "TimeoutError");
      return new Response(null, { status: failure === "lost processor response" ? 201 : 500 });
    });
    if (failure === "lost processor response") processor.mockImplementationOnce(async (url, init) => {
      await process(new Request(url, init));
      throw new Error("Disconnected after creation");
    });

    expect((await submit(post())).status).toBe(503);
    const retry = post({ ...form, email: " VISITOR@example.org " }, { "CF-Connecting-IP": "192.0.2.12" });
    expect(send).not.toHaveBeenCalled();
    const result = await submit(retry);
    expect(result.status).toBe(200);
    expect(await result.json()).toEqual({ ok: true });
    expect(send).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      to: env.CONTACT_SEND_TO, text: expect.stringContaining("ChMeetings profile not confirmed"),
    }));
    visible = true;
    expect((await submit(post())).status).toBe(200);
    expect(people.mock.calls.map(([, options]) => options.method)).toEqual(["GET", "POST", "GET", "GET"]);
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1][0]).not.toMatchObject({ text: expect.stringContaining("ChMeetings profile not confirmed") });
  });

  it("can deliver a retry if the profile never appears, without allowing another write or skipping a lookup", async () => {
    const { people, send, submit, claim } = withPrivateProcessor();
    people.mockImplementationOnce(async () => page([]))
      .mockRejectedValueOnce(new DOMException("Timed out", "TimeoutError"))
      .mockRejectedValueOnce(new Error("Lookup failed"))
      .mockImplementation(async () => page([]));
    expect((await submit(post())).status).toBe(503);
    await abortAllDurableObjects();
    expect((await submit(post())).status).toBe(503);
    expect(send).not.toHaveBeenCalled();
    send.mockResolvedValueOnce({ messageId: "" });
    expect((await submit(post())).status).toBe(503);
    const delivered = await submit(post());
    expect(delivered.status).toBe(200);
    expect(await delivered.json()).toEqual({ ok: true });
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1][0]).toMatchObject({
      text: expect.stringContaining("ChMeetings profile not confirmed"),
      replyTo: identity.email,
    });
    expect(people.mock.calls.map(([, options]) => options.method)).toEqual(["GET", "POST", "GET", "GET", "GET"]);
    expect(claim).toHaveBeenCalledOnce();
  });

  it("can still create after a failed lookup or a definite rejection of the write", async () => {
    const { people, send, submit } = withPrivateProcessor();
    people.mockRejectedValueOnce(new Error("Lookup failed"))
      .mockImplementationOnce(async () => page([]))
      .mockImplementationOnce(async () => new Response(null, { status: 403 }))
      .mockImplementationOnce(async () => page([]))
      .mockImplementationOnce(async () => new Response(null, { status: 201 }));
    expect((await submit(post())).status).toBe(503);
    expect((await submit(post())).status).toBe(503);
    expect((await submit(post())).status).toBe(200);
    expect(people.mock.calls.map(([, options]) => options.method)).toEqual(["GET", "GET", "POST", "GET", "POST"]);
    expect(send).toHaveBeenCalledOnce();
  });

  it("limits a sender even across email addresses and a normalized address even across sources", async () => {
    const { processor, send, submit } = services();
    for (let i = 0; i < 5; i++) expect((await submit(post())).status).toBe(200);
    const blocked = await submit(post({ ...form, email: "other@example.org" }));
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("Retry-After")).toBe("60");
    const otherSource = { "CF-Connecting-IP": "192.0.2.11" };
    expect((await submit(post({ ...form, email: " VISITOR@example.org " }, otherSource))).status).toBe(429);
    expect(processor).toHaveBeenCalledTimes(5);
    expect(send).toHaveBeenCalledTimes(5);
  });
});

describe("ContactGate", () => {
  it("keeps a pending write across eviction, rate limit expiry and failed reconciliation until an exact match", async () => {
    const { people } = withPrivateProcessor();
    people.mockImplementationOnce(async () => page([]))
      .mockRejectedValueOnce(new Error("Connection lost during create"))
      .mockRejectedValueOnce(new Error("Lookup failed"))
      .mockImplementationOnce(async () => page([]))
      .mockImplementationOnce(async () => page([{ id: 1, email: identity.email }]));
    const gate = env.CONTACT_GATE.getByName("pending");
    await gate.admit();
    expect(await gate.resolvePerson(identity)).toBe("failed");
    // Simulate an abrupt restart, without draining the outstanding fetch timeout signals.
    await abortAllDurableObjects();
    const again = env.CONTACT_GATE.getByName("pending");
    await runInDurableObject(again, (_, state) => {
      state.storage.kv.put("attempts", [Date.now() - 61_000]);
    });
    expect(await runDurableObjectAlarm(again)).toBe(true);
    const values = () => runInDurableObject(again, (_, state) => [...state.storage.kv.list()].map(([, value]) => value));
    expect(await values()).toEqual([true]);
    expect(await again.resolvePerson(identity)).toBe("failed");
    expect(await again.resolvePerson(identity)).toBe("pending");
    expect(await again.resolvePerson(identity)).toBe("confirmed");
    expect(await values()).toEqual([]);
    expect(people.mock.calls.map(([, options]) => options.method)).toEqual(["GET", "POST", "GET", "GET", "GET"]);
  });

  it("retains the rolling limit through eviction, ignores an early alarm, and clears expired timestamps", async () => {
    const gate = env.CONTACT_GATE.getByName("sender");
    const attempts = await Promise.all(Array.from({ length: 8 }, () => gate.admit()));
    expect(attempts.filter(Boolean)).toHaveLength(5);
    await evictDurableObject(gate);
    const again = env.CONTACT_GATE.getByName("sender");
    expect(await runDurableObjectAlarm(again)).toBe(true);
    expect(await again.admit()).toBe(false);
    await runInDurableObject(again, (_, state) => {
      state.storage.kv.put("attempts", [Date.now() - 61_000]);
    });
    expect(await runDurableObjectAlarm(again)).toBe(true);
    expect(await runInDurableObject(again, (_, state) => state.storage.kv.get("attempts"))).toBeUndefined();
    expect(await again.admit()).toBe(true);
  });

  it("coalesces simultaneous profile calls but rechecks ChMeetings after completion", async () => {
    const { processor } = services();
    let release!: (response: Response) => void;
    processor.mockReturnValueOnce(new Promise((resolve) => { release = resolve; }));
    const gate = env.CONTACT_GATE.getByName("same-person");
    const first = gate.resolvePerson(identity);
    const second = gate.resolvePerson(identity);
    // RPCs on one stub arrive in order; keep the processor pending until both have arrived.
    await gate.admit();
    release(matched());
    expect(await Promise.all([first, second])).toEqual(["confirmed", "confirmed"]);
    expect(processor).toHaveBeenCalledOnce();
    expect(await gate.resolvePerson(identity)).toBe("confirmed");
    expect(processor).toHaveBeenCalledTimes(2);
  });
});
