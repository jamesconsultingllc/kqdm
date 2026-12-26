import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { identitySchema, type ContactIdentity } from "../_shared/contact-identity.ts";
import { isProcessorToken, readBoundedJson } from "../_shared/contact-request.ts";

const PEOPLE = "https://api.chmeetings.com/api/v1/people";
const PAGE_SIZE = 25;
const MAX_PAGES = 5;
const count = z.union([z.number(), z.string().regex(/^\d+$/).transform(Number)]).pipe(z.int().nonnegative());
const peoplePage = z.object({
  status_code: count,
  errors: z.array(z.string()).max(0).nullish(),
  paging: z.object({ page: count, page_size: count, total_count: count }),
  data: z.array(z.object({ id: count, email: z.string().trim().toLowerCase().pipe(z.email()) })),
});

type PeopleFetch = (url: URL, options: RequestInit) => Promise<Response>;

async function ensurePerson(person: ContactIdentity, apiKey: string, fetcher: PeopleFetch): Promise<void> {
  const headers = { apikey: apiKey, Accept: "application/json" };
  const options = { headers, signal: AbortSignal.timeout(12_000), redirect: "error" } as const;
  const url = new URL(PEOPLE);
  url.searchParams.set("email", person.email);
  url.searchParams.set("page_size", String(PAGE_SIZE));

  // The provider's email filter is a substring match. Only a complete lookup permits creation.
  let total: number | undefined;
  const seen = new Set<number>();
  for (let page = 1; page <= MAX_PAGES; page++) {
    url.searchParams.set("page", String(page));
    const response = await fetcher(new URL(url), { ...options, method: "GET" });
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
      if (email === person.email) return;
      if (seen.has(id) || !email.includes(person.email)) throw new Error("Inconsistent People results");
      seen.add(id);
    }
    if (remaining > PAGE_SIZE) continue;

    const created = await fetcher(new URL(PEOPLE), {
      ...options,
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        first_name: person.firstName,
        last_name: person.lastName,
        email: person.email,
        ...(person.phone ? { mobile: person.phone } : {}),
        do_not_email: true,
        do_not_text: true,
      }),
    });
    if (created.status !== 201) throw new Error("People creation failed");
    return;
  }
  throw new Error("People lookup exceeded page limit");
}

interface Credentials {
  token: string | undefined;
  peopleKey: string | undefined;
}

export async function handleIdentity(request: Request, { token, peopleKey }: Credentials, fetcher: PeopleFetch = fetch): Promise<Response> {
  const respond = (status: number) => new Response(null, {
    status,
    headers: { "Cache-Control": "no-store", ...(status === 405 ? { Allow: "POST" } : {}) },
  });
  if (request.method !== "POST") return respond(405);
  if (!isProcessorToken(token) || !peopleKey?.trim()) {
    console.error("Contact processor credentials are missing or invalid.");
    return respond(503);
  }
  const supplied = request.headers.get("Authorization")?.match(/^Bearer ([0-9a-f]{64})$/i)?.[1];
  const encoder = new TextEncoder();
  if (!supplied || !timingSafeEqual(encoder.encode(supplied), encoder.encode(token))) return respond(401);

  const body = await readBoundedJson(request);
  if (body.status !== 200) return respond(body.status);
  const parsed = identitySchema.safeParse(body.data);
  if (!parsed.success) return respond(400);

  try {
    await ensurePerson(parsed.data, peopleKey, fetcher);
    return respond(204);
  } catch {
    // Fetch errors and schema errors may include the email, private records or credentials.
    console.error("Contact profile processing failed.");
    return respond(502);
  }
}
