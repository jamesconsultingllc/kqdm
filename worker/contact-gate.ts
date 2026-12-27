import { DurableObject } from "cloudflare:workers";
import type { ContactIdentity } from "../src/lib/contact-identity";
import { ChMeetings } from "./chmeetings";

const WINDOW_MS = 60_000;
const MAX_ATTEMPTS = 5;
const PENDING = "pendingProfile";
type ProfileResult = "confirmed" | "pending" | "failed";

export class ContactGate extends DurableObject<Env> {
  private inFlight?: Promise<ProfileResult>;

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
      this.inFlight = undefined;
    });
    return this.inFlight;
  }

  // ChMeetings has no create-if-absent operation. After a write that may have happened, this address only
  // looks up until an exact match appears, so a lost response or restart never creates the same person twice.
  private async processProfile(identity: ContactIdentity): Promise<ProfileResult> {
    const { storage } = this.ctx;
    const pending = storage.kv.get<boolean>(PENDING) === true;
    const signal = AbortSignal.timeout(12_000);
    let api: ChMeetings;
    try {
      api = new ChMeetings(this.env.CHMEETINGS_API, this.env.CHMEETINGS_API_KEY ?? "");
    } catch {
      console.error("Contact configuration missing or invalid: CHMEETINGS_API, CHMEETINGS_API_KEY.");
      return "failed";
    }
    try {
      if (await api.hasPerson(identity.email, signal)) {
        storage.kv.delete(PENDING);
        return "confirmed";
      }
    } catch {
      // Fetch and schema errors may include the address, other people's records or the key.
      console.error("Contact profile lookup failed.");
      return "failed";
    }
    // A completed lookup after an uncertain write releases the message to staff, but never creates again.
    if (pending) return "pending";

    storage.kv.put(PENDING, true);
    await storage.sync();
    try {
      const result = await api.createPerson(identity, signal);
      if (result === "created") return "confirmed";
      if (result === "rejected") storage.kv.delete(PENDING);
      console.error("Contact profile creation was not confirmed.");
    } catch {
      console.error("Contact profile creation result is unknown.");
    }
    return "failed";
  }
}
