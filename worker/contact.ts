import { z } from "zod";
import { contactSchema, type ContactInput } from "../src/lib/contact-schema";
import { isContactKey, readBoundedJson } from "../supabase/functions/_shared/contact-request";
import { errorResponse, jsonResponse } from "./http";

const LIVE_ORIGINS = ["https://www.kqdm.org", "https://kqdm.org", "https://kqdm.christine-james.workers.dev"];
const recipientSchema = z.email().max(254);
type ContactEnv = Pick<Env, "EMAIL" | "CONTACT_SEND_TO" | "CONTACT_GATE" | "CONTACT_GATE_KEY" | "CONTACT_PROCESSOR_TOKEN">;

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
  if (request.method !== "POST") return errorResponse(request, 405, "Method not allowed.", { Allow: "POST" });
  const { origin } = new URL(request.url);
  if (request.headers.get("Origin") !== origin) return errorResponse(request, 403, "Forbidden.");
  // Version URLs can share production bindings. Only the live site's origins may use them.
  if (!LIVE_ORIGINS.includes(origin)) return unavailable();

  const body = await readBoundedJson(request);
  if (body.status !== 200) return errorResponse(request, body.status, "Invalid request.");
  const input = contactSchema.safeParse(body.data);
  if (!input.success) return errorResponse(request, 400, "Check the contact form fields.");
  const { firstName, lastName, phone, email, trap } = input.data;
  if (trap) return success();

  const ip = request.headers.get("CF-Connecting-IP");
  const recipient = recipientSchema.safeParse(env.CONTACT_SEND_TO);
  if (!recipient.success || !ip || !isContactKey(env.CONTACT_PROCESSOR_TOKEN) || !isContactKey(env.CONTACT_GATE_KEY) || !env.CONTACT_GATE || !env.EMAIL) {
    console.error("Contact service is not configured.");
    return unavailable();
  }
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
    const result = await env.EMAIL.send(ownerMessage(recipient.data, input.data, profile === "pending"));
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
