import { z } from "zod";
import { contactSchema } from "../src/lib/contact-schema";
import { ownerMessage } from "./contact-email";
import { isContactKey, readBoundedJson } from "./json";
import { errorResponse, jsonResponse } from "./http";

// CONTACT_SEND_TO holds one address or a short comma-separated list. Each must be a verified Email Sending destination.
const recipientSchema = z.string()
  .transform((value) => [...new Set(value.split(",").map((address) => address.trim().toLowerCase()))])
  .pipe(z.array(z.email().max(254)).min(1).max(5));
type ContactEnv = Pick<Env, "EMAIL" | "CONTACT_SEND_TO" | "CONTACT_GATE" | "CONTACT_GATE_KEY" | "CHMEETINGS_API_KEY" | "TURNSTILE_SECRET"> & {
  CHMEETINGS_API: string;
  TURNSTILE_HOSTNAMES: string;
};

// Keep verification separate from the visitor's fields and the honeypot discard path.
const submission = contactSchema.extend({ "cf-turnstile-response": z.unknown().optional() });
const verifiedResponse = z.object({
  success: z.literal(true),
  action: z.string().optional(),
  hostname: z.string(),
  "error-codes": z.array(z.string()).max(0).optional(),
});

async function verifyContact(token: unknown, secret: string, ip: string): Promise<z.infer<typeof verifiedResponse> | "rejected" | "unavailable"> {
  if (typeof token !== "string" || token.length > 2048 || !token.trim()) return "rejected";
  try {
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ secret, response: token, remoteip: ip }),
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

// "*.previews.example.org" approves exactly one label below it, which is how Preview URLs are named.
function approvedHost(entry: string, hostname: string): boolean {
  const host = entry.trim();
  if (!host.startsWith("*.")) return host === hostname;
  const suffix = host.slice(1);
  return hostname.endsWith(suffix) && /^[a-z0-9-]+$/.test(hostname.slice(0, -suffix.length));
}

async function gateName(key: CryptoKey, value: string): Promise<string> {
  const digest = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return btoa(String.fromCharCode(...new Uint8Array(digest)));
}

export async function handleContact(request: Request, env: ContactEnv): Promise<Response> {
  const success = () => jsonResponse(request, '{"ok":true}', 200, { "Cache-Control": "no-store" });
  const unavailable = () => errorResponse(request, 503, "Unable to send your message. Please try again.");
  const rejected = () => errorResponse(request, 403, "Verification failed. Please try again.");
  if (request.method !== "POST") return errorResponse(request, 405, "Method not allowed.", { Allow: "POST" });
  const { origin, hostname, protocol } = new URL(request.url);
  if (!["http:", "https:"].includes(protocol) || request.headers.get("Origin") !== origin) {
    return errorResponse(request, 403, "Forbidden.");
  }

  const body = await readBoundedJson(request);
  if (body.status !== 200) return errorResponse(request, body.status, "Invalid request.");
  const input = submission.safeParse(body.data);
  if (!input.success) return errorResponse(request, 400, "Check the contact form fields.");
  const { "cf-turnstile-response": token, ...contact } = input.data;
  const { firstName, lastName, phone, email, trap } = contact;
  if (trap) return success();

  const ip = request.headers.get("CF-Connecting-IP");
  const recipient = recipientSchema.safeParse(env.CONTACT_SEND_TO);
  const hosts = env.TURNSTILE_HOSTNAMES?.trim();
  const approved = hosts === "*" || (origin === `https://${hostname}` && hosts?.split(",").some((host) => approvedHost(host, hostname)));
  const dummy = /^[123]x0{31}AA$/.test(env.TURNSTILE_SECRET);
  const invalid = [
    !approved && "TURNSTILE_HOSTNAMES",
    (!env.TURNSTILE_SECRET?.trim() || (dummy && hosts !== "*")) && "TURNSTILE_SECRET",
    !env.CHMEETINGS_API?.trim() && "CHMEETINGS_API",
    !env.CHMEETINGS_API_KEY?.trim() && "CHMEETINGS_API_KEY",
    !isContactKey(env.CONTACT_GATE_KEY) && "CONTACT_GATE_KEY",
    !env.CONTACT_GATE && "CONTACT_GATE",
    !env.EMAIL && "EMAIL",
  ].filter(Boolean);
  if (!recipient.success || !ip || invalid.length) {
    if (!recipient.success) invalid.push("CONTACT_SEND_TO");
    if (!ip) invalid.push("CF-Connecting-IP");
    console.error(`Contact configuration missing or invalid: ${invalid.join(", ")}.`);
    return unavailable();
  }
  // Cloudflare's public test keys return example.com without an action, regardless of the site's hostname.
  if (dummy && token !== "XXXX.DUMMY.TOKEN.XXXX") return rejected();
  const verification = await verifyContact(token, env.TURNSTILE_SECRET, ip);
  if (verification === "unavailable") return unavailable();
  if (verification === "rejected" || verification.hostname !== (dummy ? "example.com" : hostname) ||
      verification.action !== (dummy ? undefined : "contact")) return rejected();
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
      console.error("Contact profile was not confirmed.");
      return unavailable();
    }
    stage = "email";
    const result = await env.EMAIL.send(ownerMessage(recipient.data, contact, profile === "pending"));
    if (!result?.messageId?.trim()) {
      console.error("Contact email was not acknowledged.");
      return unavailable();
    }
    return success();
  } catch (error) {
    // Email Service errors carry a code such as E_RECIPIENT_PLAN_RESTRICTED; messages can contain addresses, so log only the code.
    const code = error instanceof Error && "code" in error && typeof error.code === "string" && /^E_[A-Z_]{1,60}$/.test(error.code)
      ? error.code : undefined;
    console.error({ event: "contact_failed", stage, ...(code ? { code } : {}) });
    return unavailable();
  }
}
