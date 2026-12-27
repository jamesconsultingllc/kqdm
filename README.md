# Kings & Queens Deliverance Ministries

The KQDM website helps people find a church family and support its ministry. The giving metric is monthly donations completed on the church's Zeffy giving page from the site.

React Router shares one navigation and footer across public pages. Vite builds the site, and the Cloudflare Worker serves `dist/`, the two same-origin site APIs and a private profile-creation callback.

## Development

Use Node.js 22.22.2+ or 24.15+ and npm. From a fresh checkout:

```sh
npm ci
npm run typecheck
npm run dev
```

`npm run dev` starts Vite only. For the site and API together, apply [the local Events setup](#events) and run `npm run dev:all`. Vite serves [the local website](http://localhost:8080) and forwards `/api/*` to Wrangler on port 8787. To try the production build with its response headers, run `npm run build` followed by `npm run dev:api`.

### Checks

```sh
npm run lint
npm run typecheck
npm test
npm run test:e2e
npm run build
npx wrangler deploy --dry-run
```

Type checking regenerates `worker-configuration.d.ts` from `wrangler.jsonc`. Do not edit or commit it. The Workers Vitest project runs with local SQLite, synthetic bindings and no external network access. The Playwright suite uses mocked submissions and axe-core; install Chromium with `npx playwright install chromium` if it is missing. Also check keyboard navigation, visible focus, contrast, zoom and mobile reflow manually.

Check the separate Deno entry point with Deno 2:

```sh
deno check --no-lock --node-modules-dir=none --config supabase/functions/submit-contact/deno.json supabase/functions/submit-contact/index.ts
```

## Contact

1. The browser posts JSON to `/api/contact`. The Worker checks the live origin, limits the body to 30,000 bytes, validates the fields and discards honeypots. `ContactGate` allows five submissions per rolling minute per IP and per normalized address. The objects use keyed names and store expiring admission timestamps and, for addresses, a pending-write flag. They never store contact details or messages.
2. The Worker sends only first name, last name, email and optional phone to the authenticated `submit-contact` function on Lovable Cloud. The function validates that subset again. It searches active ChMeetings People by email and checks the results for an exact, trimmed, case-insensitive match. It never edits existing profiles. After a complete lookup with no match, it creates a profile opted out of bulk email and text messages.
3. Cloudflare Email Sending sends the contact details, interests and message to `info@kqdm.org` from `website@notify.kqdm.org`. The visitor's address is the reply-to address. No website database, queue or ChMeetings note holds the message. The browser receives no profile data.

Success means Cloudflare accepted the email, not that it reached the inbox. On failure the form keeps entries for a manual retry. Overlapping submissions for the same address share the profile operation, not the email. If the church enables Join Date, ChMeetings defaults a new person's date to today and its API cannot clear it.

ChMeetings has no atomic create-if-absent operation. After a complete lookup finds no match, the processor must redeem a single-use claim at the production Worker's `/api/contact/claim` endpoint. This callback carries only the opaque address-gate ID and a random per-attempt value, not contact fields or reusable credentials. The gate records a pending flag **before** allowing the create. Unused claims expire when the processor call ends or the gate restarts. A request lost before the claim, a failed lookup or a definite rejection can be retried.

After an acknowledged or uncertain create (including a lost response after the claim), retries only look up the address until an exact match is visible. The flag survives restarts and does not expire with the rate limit. If the profile never appears, the visitor can use phone or email. Staff must reconcile the pending operation in ChMeetings before the form can succeed for that address. External writers can still race the original lookup.

Local and Preview origins cannot submit to live services. Use the tests for the full contact flow. Do not use real visitor data, production credentials or remote bindings in tests.

## Events

`GET /api/events` shows public events for the next six months. The API and the page use the church's local day (`America/Chicago`), even when a visitor is in a different time zone. The list skips weekly services and displays the next occurrence of other recurring events. D1 caches the public list for 15 minutes and supplies the last good result if ChMeetings is unavailable.

For local Events development, put a dedicated read-only Events key named `CHMEETINGS_API_KEY` in the ignored `.dev.vars` file, then run `npx wrangler d1 migrations apply kqdm --local` and `npm run dev:all`. Without a key or cached result the API reports that events are unavailable. Never use a `VITE_` prefix for a secret.

Use a 16:9 landscape JPG, ideally 1920 × 1080 px. See the [event image prompt and cropping guide](.agents/skills/event-images/SKILL.md).

## Deployment

Use the platform secret stores, not the repository, browser bundle, shell arguments or logs.

1. Generate two independent random 32-byte values encoded as 64 hex characters. Set `CONTACT_PROCESSOR_TOKEN` in both the private function and the production Worker. Set `CONTACT_GATE_KEY` only on the production Worker. Keep this naming key stable across bearer rotations: changing it selects new objects and loses access to pending flags. Set a separate parent-church `CHMEETINGS_PEOPLE_API_KEY` with `people:write` (includes read) **only** in the private function. A ministry-only key cannot create people. Do not grant delete or master access.
2. Deploy the private function, its shared modules and its Deno import map before enabling the Worker. Deploy the revised handler and `supabase/config.toml` together: the handler requires its own bearer token before reading input instead of accepting a browser JWT. Never disable gateway verification on the old handler. Keep the production Worker reachable from the processor at the fixed HTTPS `CREATE_CLAIM_URL` in `supabase/functions/_shared/contact-request.ts`. Do not redirect that URL to a Preview or another service. If it is unavailable the processor must not create profiles.
3. Set the Worker's Events-only `CHMEETINGS_API_KEY`. Apply the Events cache migration to the intended production and Preview D1 databases separately. Do not rewrite applied contact migrations or expose historical submissions. The current contact flow does not use those tables.
4. Verify the `notify.kqdm.org` sending domain, ministry inbox and restricted `EMAIL` binding. The `kqdm` Worker uses SQLite-backed `ContactGate` objects. `public/_headers` restricts browser API calls to the same origin.

Workers Builds serves the site as a single-page app. Non-production branches use `wrangler preview` with a separate D1 cache. Treat Preview URLs as public unless access controls are configured. Never give Previews the contact token, gate key, People key or a mail binding. Use a separate read-only Events key if a Preview needs event data.
