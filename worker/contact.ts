import { z } from "zod";
import { contactSchema, type ContactInput } from "../src/lib/contact-schema";
import { isContactKey, readBoundedJson } from "../supabase/functions/_shared/contact-request";
import { errorResponse, jsonResponse } from "./http";

const LIVE_ORIGINS = ["https://www.kqdm.org", "https://kqdm.org", "https://kqdm.christine-james.workers.dev"];
const recipientSchema = z.email().max(254);
type ContactEnv = Pick<Env, "EMAIL" | "CONTACT_SEND_TO" | "CONTACT_GATE" | "CONTACT_GATE_KEY" | "CONTACT_PROCESSOR_TOKEN" | "TURNSTILE_HOSTNAMES" | "TURNSTILE_SECRET">;

// Keep verification separate from the visitor's fields and the honeypot discard path.
const submission = contactSchema.extend({ "cf-turnstile-response": z.unknown().optional() });
const verifiedResponse = z.object({
  success: z.literal(true),
  action: z.string().optional(),
  hostname: z.string(),
  "error-codes": z.array(z.string()).max(0).optional(),
});

async function verifyContact(token: unknown, secret: string, ip?: string): Promise<z.infer<typeof verifiedResponse> | "rejected" | "unavailable"> {
  if (typeof token !== "string" || token.length > 2048 || !token.trim()) return "rejected";
  try {
    const params = new URLSearchParams({ secret, response: token });
    if (ip) params.set("remoteip", ip);
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params,
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error("Siteverify unavailable");
    const body = await readBoundedJson(response, 16_384);
    if (body.status !== 200) throw new Error("Unreadable Siteverify response");
    const result = verifiedResponse.safeParse(body.data);
    if (result.success) return result.data;
    const errors = z.object({ "error-codes": z.array(z.string()) }).safeParse(body.data);
    if (errors.success && errors.data["error-codes"].some((code) =>
      ["internal-error", "missing-input-secret", "invalid-input-secret", "bad-request"].includes(code))) {
      throw new Error("Siteverify service error");
    }
    return "rejected";
  } catch {
    console.error({ event: "contact_failed", stage: "verification" });
    return "unavailable";
  }
}

async function gateName(key: CryptoKey, value: string): Promise<string> {
  const digest = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return btoa(String.fromCharCode(...new Uint8Array(digest)));
}

function ownerMessage(to: string, { firstName, lastName, email, phone, interests, message }: ContactInput, pending: boolean): EmailMessageBuilder {
  const notice = pending
    ? "ChMeetings profile not confirmed. Check for a delayed or archived record before adding this person manually.\n\n"
    : "";
  return {
    from: { name: "KQDM Website", email: "website@notify.kqdm.org" },
    to,
    subject: "New ministry contact message",
    replyTo: email,
    text: `${notice}Name: ${firstName} ${lastName}\nEmail: ${email}\nPhone: ${phone || "Not provided"}\nInterested In: ${interests.join(", ")}\n\n${message}`,
  };
}

export async function handleContact(request: Request, env: ContactEnv): Promise<Response> {
  const success = () => jsonResponse(request, '{"ok":true}', 200, { "Cache-Control": "no-store" });
  const unavailable = () => errorResponse(request, 503, "Unable to send your message. Please try again.");
  const rejected = () => errorResponse(request, 403, "Verification failed. Please try again.");
  if (request.method !== "POST") return errorResponse(request, 405, "Method not allowed.", { Allow: "POST" });
  const { origin, hostname } = new URL(request.url);
  if (request.headers.get("Origin") !== origin) return errorResponse(request, 403, "Forbidden.");
  // Cloudflare's three public dummy secrets are for loopback verification only.
  const testOnly = /^[123]x0{31}AA$/.test(env.TURNSTILE_SECRET);
  if (testOnly ? !["localhost", "127.0.0.1"].includes(hostname) : !LIVE_ORIGINS.includes(origin)) return unavailable();

  const body = await readBoundedJson(request);
  if (body.status !== 200) return errorResponse(request, body.status, "Invalid request.");
  const input = submission.safeParse(body.data);
  if (!input.success) return errorResponse(request, 400, "Check the contact form fields.");
  const { "cf-turnstile-response": token, ...contact } = input.data;
  const { firstName, lastName, phone, email, trap } = contact;
  if (trap) return success();

  if (testOnly) {
    // Dummy responses have no action. Never let one reach admission, ChMeetings or mail.
    if (token !== "XXXX.DUMMY.TOKEN.XXXX") return rejected();
    const check = await verifyContact(token, env.TURNSTILE_SECRET);
    if (check === "unavailable") return unavailable();
    if (check === "rejected" || check.hostname !== "example.com" || check.action !== undefined) return rejected();
    return jsonResponse(request, '{"testVerified":true}', 200, { "Cache-Control": "no-store" });
  }

  const ip = request.headers.get("CF-Connecting-IP");
  const recipient = recipientSchema.safeParse(env.CONTACT_SEND_TO);
  const approved = env.TURNSTILE_HOSTNAMES?.split(",").some((host) => host.trim() === hostname);
  if (!recipient.success || !approved || !env.TURNSTILE_SECRET?.trim() || !ip || !isContactKey(env.CONTACT_PROCESSOR_TOKEN) ||
      !isContactKey(env.CONTACT_GATE_KEY) || !env.CONTACT_GATE || !env.EMAIL) {
    console.error("Contact service is not configured.");
    return unavailable();
  }
  const verification = await verifyContact(token, env.TURNSTILE_SECRET, ip);
  if (verification === "unavailable") return unavailable();
  if (verification === "rejected" || verification.hostname !== hostname || verification.action !== "contact") return rejected();
  let stage = "admission";
  try {
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.CONTACT_GATE_KEY), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const source = env.CONTACT_GATE.getByName(await gateName(key, `ip:${ip}`));
    const person = env.CONTACT_GATE.getByName(await gateName(key, `email:${email}`));
    if (!await source.admit() || !await person.admit()) {
      return errorResponse(request, 429, "Please try again in a minute.", { "Retry-After": "60" });
    }
    stage = "profile";
    const profile = await person.resolvePerson({ firstName, lastName, email, phone });
    if (profile !== "confirmed" && profile !== "pending") {
      console.error("Contact processor did not confirm success.");
      return unavailable();
    }
    stage = "email";
    const result = await env.EMAIL.send(ownerMessage(recipient.data, contact, profile === "pending"));
    if (!result?.messageId?.trim()) {
      console.error("Contact email was not acknowledged.");
      return unavailable();
    }
    return success();
  } catch {
    console.error({ event: "contact_failed", stage });
    return unavailable();
  }
}
