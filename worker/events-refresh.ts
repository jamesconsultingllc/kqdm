import { DurableObject } from "cloudflare:workers";
import { refreshPublicEvents } from "./events";

// A single instance refreshes the shared calendar, so overlapping cache misses across isolates wait for one
// refresh instead of each calling ChMeetings, whose request quota is shared with Contact.
export class EventsRefresh extends DurableObject<Env> {
  private inFlight?: Promise<string | null>;

  async refresh(): Promise<string | null> {
    this.inFlight ??= refreshPublicEvents(this.env).finally(() => {
      this.inFlight = undefined;
    });
    return this.inFlight;
  }
}
