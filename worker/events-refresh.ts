import { DurableObject } from "cloudflare:workers";
import { refreshPublicEvents } from "./events";

const RETRY_AT = "retryAt";

// A single instance refreshes the shared calendar, so overlapping cache misses across isolates wait for one
// refresh instead of each calling ChMeetings, whose request quota is shared with Contact. After a failed refresh
// or cache write it pauses refreshes so callers use the bounded stale copy instead of retrying upstream.
export class EventsRefresh extends DurableObject<Env> {
  private inFlight?: Promise<string | null>;

  async refresh(): Promise<string | null> {
    const { kv } = this.ctx.storage;
    if ((kv.get<number>(RETRY_AT) ?? 0) > Date.now()) return null;
    this.inFlight ??= refreshPublicEvents(this.env).then((result) => {
      if (result.retryAfterMs) kv.put(RETRY_AT, Date.now() + result.retryAfterMs);
      else kv.delete(RETRY_AT);
      return result.body;
    }).finally(() => {
      this.inFlight = undefined;
    });
    return this.inFlight;
  }
}
