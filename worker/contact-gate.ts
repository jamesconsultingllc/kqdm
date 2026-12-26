import { DurableObject } from "cloudflare:workers";
import type { ContactIdentity } from "../supabase/functions/_shared/contact-identity";

const PROCESSOR = "https://c--18acae71-c7d5-4590-98a8-64f39f2bee71-prod.lovable.cloud/functions/v1/submit-contact";
const WINDOW_MS = 60_000;
const MAX_ATTEMPTS = 5;

export class ContactGate extends DurableObject<Env> {
  private inFlight?: Promise<boolean>;

  // Only admission times are stored. The read, decision and write are synchronous.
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
    } else {
      await storage.deleteAll();
    }
  }

  // Overlapping submissions for the same email share only the lookup/create, never the email send.
  async ensurePerson(identity: ContactIdentity): Promise<boolean> {
    this.inFlight ??= fetch(PROCESSOR, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.env.CONTACT_PROCESSOR_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify(identity),
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    }).then((response) => response.status === 204).finally(() => { this.inFlight = undefined; });
    return this.inFlight;
  }
}
