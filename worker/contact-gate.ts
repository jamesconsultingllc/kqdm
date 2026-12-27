import { DurableObject } from "cloudflare:workers";
import type { ContactIdentity } from "../supabase/functions/_shared/contact-identity";
import { CREATE_CLAIM, CREATE_CLAIM_HEADER, PROFILE_WRITE_HEADER } from "../supabase/functions/_shared/contact-request";
import { errorResponse } from "./http";

const PROCESSOR = "https://c--18acae71-c7d5-4590-98a8-64f39f2bee71-prod.lovable.cloud/functions/v1/submit-contact";
const WINDOW_MS = 60_000;
const MAX_ATTEMPTS = 5;
const PENDING = "pendingProfile";
type ProfileResult = "confirmed" | "pending" | "failed";

export class ContactGate extends DurableObject<Env> {
  private inFlight?: Promise<ProfileResult>;
  private createClaim?: string;

  // The admission read, decision and write are synchronous.
  async admit(): Promise<boolean> {
    const now = Date.now();
    const { storage } = this.ctx;
    const recent = (storage.kv.get<number[]>("attempts") ?? []).filter((time) => time > now - WINDOW_MS);
    if (recent.length >= MAX_ATTEMPTS) return false;
    storage.kv.put("attempts", [...recent, now]);
    await storage.setAlarm(now + WINDOW_MS);
    return true;
  }

  async alarm(): Promise<void> {
    const { storage } = this.ctx;
    const latest = storage.kv.get<number[]>("attempts")?.at(-1);
    if (latest !== undefined && latest + WINDOW_MS > Date.now()) {
      await storage.setAlarm(latest + WINDOW_MS);
    } else if (storage.kv.get(PENDING)) {
      storage.kv.delete("attempts");
    } else {
      await storage.deleteAll();
    }
  }

  // Overlapping submissions for the same email share only the lookup/create, never the email send.
  async resolvePerson(identity: ContactIdentity): Promise<ProfileResult> {
    this.inFlight ??= this.processProfile(identity).finally(() => {
      this.createClaim = undefined;
      this.inFlight = undefined;
    });
    return this.inFlight;
  }

  // Only a processor that completed the lookup can claim this attempt. Restarting revokes unused claims.
  async claimCreate(claim: string): Promise<boolean> {
    const encoder = new TextEncoder();
    if (!this.createClaim || !CREATE_CLAIM.test(claim) ||
        !crypto.subtle.timingSafeEqual(encoder.encode(claim), encoder.encode(this.createClaim))) return false;
    this.createClaim = undefined;
    // The output gate persists the marker before the processor can issue its POST.
    this.ctx.storage.kv.put(PENDING, true);
    return true;
  }

  private async processProfile(identity: ContactIdentity): Promise<ProfileResult> {
    const { kv } = this.ctx.storage;
    const lookupOnly = kv.get<boolean>(PENDING) === true;
    const headers = new Headers({ Authorization: `Bearer ${this.env.CONTACT_PROCESSOR_TOKEN}`, "Content-Type": "application/json" });
    if (!lookupOnly) {
      this.createClaim = `${this.ctx.id.toString()}.${crypto.randomUUID()}`;
      headers.set(CREATE_CLAIM_HEADER, this.createClaim);
    }
    const response = await fetch(PROCESSOR, {
      method: "POST",
      headers,
      body: JSON.stringify(lookupOnly ? { lookupOnly, email: identity.email } : identity),
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    }).catch(() => {
      // Do not let the runtime log an upstream exception across the RPC boundary.
      console.error("Contact processor response unavailable.");
      return null;
    });
    if (!response) return "failed";
    const write = response.headers.get(PROFILE_WRITE_HEADER);
    // A completed retry lookup can release the message to staff, but never authorize another create.
    if (lookupOnly && response.status === 404 && write === "none") return "pending";
    if (write === "none") {
      if (!lookupOnly || response.status === 204) kv.delete(PENDING);
      return response.status === 204 ? "confirmed" : "failed";
    }
    return response.status === 204 && !lookupOnly && write === "created" && kv.get(PENDING) === true
      ? "confirmed" : "failed";
  }
}

export async function handleCreateClaim(request: Request, gates: Env["CONTACT_GATE"]): Promise<Response> {
  if (request.method !== "POST") return errorResponse(request, 405, "Method not allowed.", { Allow: "POST" });
  const denied = () => errorResponse(request, 403, "Forbidden.");
  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return denied();
  const claim = authorization.slice(7);
  const match = CREATE_CLAIM.exec(claim);
  if (!match) return denied();
  let id: DurableObjectId;
  try {
    id = gates.idFromString(match[1]);
  } catch {
    return denied();
  }
  try {
    if (!await gates.get(id).claimCreate(claim)) return denied();
    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  } catch {
    console.error("Contact creation claim could not be confirmed.");
    return errorResponse(request, 503, "Unavailable.");
  }
}
