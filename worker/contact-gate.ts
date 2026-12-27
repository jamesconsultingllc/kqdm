import { DurableObject } from "cloudflare:workers";
import type { ContactIdentity } from "../supabase/functions/_shared/contact-identity";
import { PROFILE_WRITE_HEADER } from "../supabase/functions/_shared/contact-request";

const PROCESSOR = "https://c--18acae71-c7d5-4590-98a8-64f39f2bee71-prod.lovable.cloud/functions/v1/submit-contact";
const WINDOW_MS = 60_000;
const MAX_ATTEMPTS = 5;
const PENDING = "pendingProfile";

export class ContactGate extends DurableObject<Env> {
  private inFlight?: Promise<boolean>;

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
  async ensurePerson(identity: ContactIdentity): Promise<boolean> {
    this.inFlight ??= this.processProfile(identity).finally(() => { this.inFlight = undefined; });
    return this.inFlight;
  }

  private async processProfile(identity: ContactIdentity): Promise<boolean> {
    const { kv } = this.ctx.storage;
    const lookupOnly = kv.get<boolean>(PENDING) === true;
    // Persist before the network call. Even an acknowledged create may not be searchable yet.
    if (!lookupOnly) kv.put(PENDING, true);
    const response = await fetch(PROCESSOR, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.env.CONTACT_PROCESSOR_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify(lookupOnly ? { lookupOnly, email: identity.email } : identity),
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    }).catch(() => {
      // Do not let the runtime log an upstream exception across the RPC boundary.
      console.error("Contact processor response unavailable.");
      return null;
    });
    if (!response) return false;
    const write = response.headers.get(PROFILE_WRITE_HEADER);
    if (write === "none" && (!lookupOnly || response.status === 204)) kv.delete(PENDING);
    return response.status === 204 && (write === "none" || (!lookupOnly && write === "created"));
  }
}
