import { z } from "zod";
import type { ContactIdentity } from "../src/lib/contact-identity";
import { readBoundedJson } from "./json";

const PAGE_SIZE = 25;
const MAX_PAGES = 5;
const count = z.union([z.number(), z.string().regex(/^\d+$/).transform(Number)]).pipe(z.int().nonnegative());
const peoplePage = z.object({
  status_code: count,
  errors: z.array(z.string()).max(0).nullish(),
  paging: z.object({ page: count, page_size: count, total_count: count }),
  data: z.array(z.object({ id: count, email: z.string().trim().toLowerCase().pipe(z.email()) })),
});

export type Fetcher = (url: string, options: RequestInit) => Promise<Response>;

// One client and one API key for every ChMeetings call. Each method adds its path to the configured base URL.
export class ChMeetings {
  private readonly base: string;

  constructor(base: string, private readonly apiKey: string,
    private readonly fetcher: Fetcher = (url, options) => fetch(url, options)) {
    const url = new URL(base);
    if (url.protocol !== "https:" || url.username || url.password || /[?#]/.test(url.href) || !apiKey.trim()) {
      throw new Error("Invalid ChMeetings configuration");
    }
    this.base = url.href.replace(/\/+$/, "");
  }

  private get(url: URL, signal: AbortSignal) {
    return this.fetcher(url.href, {
      method: "GET", headers: { apikey: this.apiKey, Accept: "application/json" }, redirect: "error", signal,
    });
  }

  events(params: { from: string; to: string; page: number; page_size: number }, eventId?: number) {
    const url = new URL(eventId === undefined ? `${this.base}/events` : `${this.base}/events/${eventId}/occurrences`);
    for (const [name, value] of Object.entries(params)) url.searchParams.set(name, String(value));
    return this.get(url, AbortSignal.timeout(8_000));
  }

  async hasPerson(address: string, signal: AbortSignal): Promise<boolean> {
    const url = new URL(`${this.base}/people`);
    url.searchParams.set("email", address);
    url.searchParams.set("page_size", String(PAGE_SIZE));

    // The provider's email filter is a substring match. Only a complete lookup permits creation.
    let total: number | undefined;
    const seen = new Set<number>();
    for (let page = 1; page <= MAX_PAGES; page++) {
      url.searchParams.set("page", String(page));
      const response = await this.get(url, signal);
      if (response.status !== 200) throw new Error("People lookup failed");
      const body = await readBoundedJson(response, 512_000);
      if (body.status !== 200) throw new Error("Unreadable People response");
      const { status_code, paging, data } = peoplePage.parse(body.data);
      total ??= paging.total_count;
      const remaining = total - (page - 1) * PAGE_SIZE;
      if (status_code !== 200 || paging.page !== page || paging.page_size !== PAGE_SIZE ||
          paging.total_count !== total || data.length !== Math.min(remaining, PAGE_SIZE)) {
        throw new Error("Incomplete People response");
      }
      for (const { id, email } of data) {
        if (email === address) return true;
        if (seen.has(id) || !email.includes(address)) throw new Error("Inconsistent People results");
        seen.add(id);
      }
      if (remaining <= PAGE_SIZE) return false;
    }
    throw new Error("People lookup exceeded page limit");
  }

  async createPerson(person: ContactIdentity, signal: AbortSignal): Promise<"created" | "rejected" | "unknown"> {
    const created = await this.fetcher(`${this.base}/people`, {
      method: "POST",
      redirect: "error",
      signal,
      headers: { apikey: this.apiKey, Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({
        first_name: person.firstName,
        last_name: person.lastName,
        email: person.email,
        ...(person.phone ? { mobile: person.phone } : {}),
        do_not_email: true,
        do_not_text: true,
      }),
    });
    if (created.status === 201) return "created";
    // Only documented rejections rule out a late write.
    return [400, 401, 403, 429].includes(created.status) ? "rejected" : "unknown";
  }
}
