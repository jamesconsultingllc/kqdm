# Kings & Queens Deliverance Ministries

The KQDM website helps people find a church family and support its ministry. The giving metric is monthly donations completed on the church's Zeffy giving page from the site.

React Router shares one navigation and footer across public pages. Vite builds the site, and the Cloudflare Worker serves `dist/`, the two same-origin site APIs and a private profile-creation callback.

## Development

Use the Node.js version pinned in `.node-version` for Workers Builds and npm. From a fresh checkout:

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

Type checking regenerates `worker-configuration.d.ts` from `wrangler.jsonc`. Do not edit or commit it. The Workers Vitest project runs with local SQLite, synthetic bindings and no external network access. The Playwright suite uses a separate `.playwright-site.local` build, a simulated verification widget, mocked submissions and axe-core; install Chromium with `npx playwright install chromium` if it is missing. Also check keyboard navigation, visible focus, contrast, zoom and mobile reflow manually.

Check the separate Deno entry point with Deno 2:

```sh
deno check --no-lock --node-modules-dir=none --config supabase/functions/submit-contact/deno.json supabase/functions/submit-contact/index.ts
```

## Contact

1. The browser posts JSON to `/api/contact`. The Worker checks the live origin, limits the body to 30,000 bytes, validates the fields and discards honeypots. It sends only the verification token, secret and Cloudflare client IP to [Turnstile Siteverify](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/). Verification must succeed for the `contact` action and the exact approved request hostname. No verification token goes to storage, ChMeetings or email.
2. `ContactGate` allows five verified submissions per rolling minute per IP and per normalized address. The objects use keyed names and store expiring admission timestamps and, for addresses, a pending-write flag. They never store contact details or messages.
3. The Worker sends only first name, last name, email and optional phone to the authenticated `submit-contact` function on Lovable Cloud. The function validates that subset again. It searches active ChMeetings People by email and checks the results for an exact, trimmed, case-insensitive match. It never edits existing profiles. After a complete lookup with no match, it creates a profile opted out of bulk email and text messages.
4. Cloudflare Email Sending sends the contact details, interests and message to the inbox configured by the Worker secret `CONTACT_SEND_TO` from `website@notify.kqdm.org`. The visitor's address is the reply-to address. The public email link is independent of the submission inbox. No website database, queue or ChMeetings note holds the message. The browser receives no profile data.

Success means Cloudflare accepted the email, not that it reached the inbox. On failure the form keeps entries for a manual retry. Overlapping submissions for the same address share the profile operation, not the email. If the church enables Join Date, ChMeetings defaults a new person's date to today and its API cannot clear it.

ChMeetings has no atomic create-if-absent operation. After a complete lookup finds no match, the processor must redeem a single-use claim at the production Worker's `/api/contact/claim` endpoint. This callback carries only the opaque address-gate ID and a random per-attempt value, not contact fields or reusable credentials. The gate records a pending flag **before** allowing the create. Unused claims expire when the processor call ends or the gate restarts. A request lost before the claim, a failed lookup or a definite rejection can be retried.

After an acknowledged or uncertain create (including a lost response after the claim), retries only look up the address until an exact match is visible. The flag survives restarts and does not expire with the rate limit. An uncertain initial attempt or failed lookup returns an error. If a manual retry completes a full lookup but still finds no match, the Worker sends the message with a private note asking ministry staff to check ChMeetings. Staff should check for delayed, archived or merged records and confirm the earlier write did not succeed before adding anyone manually. Only an exact match clears the pending flag. External writers can still race the original lookup.

Local and Preview origins cannot submit to live services. Without a configured widget, verification is unavailable and visitors can still use the phone and email links. Each retry needs a fresh token. Use the tests for the full contact flow. Do not use real visitor data, production credentials or remote bindings in tests.

### Local Turnstile

Use a matching pair of [Cloudflare dummy keys](https://developers.cloudflare.com/turnstile/troubleshooting/testing/). Set `VITE_TURNSTILE_SITE_KEY` (public widget key) and `TURNSTILE_SECRET` (Worker only) in the ignored `.env.local` at the checkout root. If `.dev.vars` exists, Wrangler ignores `.env.local`: put `TURNSTILE_SECRET` in `.dev.vars` instead. Restart `npm run dev:all` and open [Contact](http://localhost:8080/contact). Never prefix a secret with `VITE_`.

On `localhost` and `127.0.0.1` only, a dummy verification checks Siteverify's test response (`example.com`, no action). A pass displays “Local verification passed. No message was sent.” It never calls ChMeetings or sends email. Dummy keys cannot authorize delivery. Vite also reads `.env.local` during builds, so never deploy a local test build.

## Events

`GET /api/events` shows public events for the next six months. The API and the page use the church's local day (`America/Chicago`), even when a visitor is in a different time zone. The list skips weekly services and displays the next occurrence of other recurring events. To bound upstream requests, a refresh reads up to five pages of 100 events and checks up to 20 eligible recurring series. If either limit is exceeded or paging is inconsistent, it rejects the refresh instead of caching a partial calendar.

D1 caches the list for 15 minutes. On refresh failure, the Worker can serve a non-cacheable copy up to one hour old. After that it returns 503. The visible page checks every five minutes and hides old cards if the server reports the calendar unavailable. To invalidate a snapshot after changing an event's visibility, remove just that row in the affected D1 database: `DELETE FROM api_cache WHERE key = 'chmeetings:public-events:v1';`. Previously fetched pages and browser caches can take up to five minutes to refresh.

For local Events development, put a dedicated read-only Events key named `CHMEETINGS_API_KEY` in the ignored `.dev.vars` file, then run `npx wrangler d1 migrations apply kqdm --local` and `npm run dev:all`. Without a key or cached result the API reports that events are unavailable. Never use a `VITE_` prefix for a secret.

Use a 16:9 landscape JPG, ideally 1920 × 1080 px. See the [event image prompt and cropping guide](.agents/skills/event-images/SKILL.md).

## Deployment

Use the platform secret stores, not the repository, browser bundle, shell arguments or logs.

1. Generate two independent random 32-byte values encoded as 64 hex characters. Set `CONTACT_PROCESSOR_TOKEN` in both the private function and the production Worker. Set `CONTACT_GATE_KEY` only on the production Worker. Keep this naming key stable across bearer rotations: changing it selects new objects and loses access to pending flags. Set a separate parent-church `CHMEETINGS_PEOPLE_API_KEY` with `people:write` (includes read) **only** in the private function. A ministry-only key cannot create people. Do not grant delete or master access.
2. Deploy the private function, its shared modules and its Deno import map before enabling the Worker. Deploy the revised handler and `supabase/config.toml` together: the handler requires its own bearer token before reading input instead of accepting a browser JWT. Never disable gateway verification on the old handler. Keep the production Worker reachable from the processor at the fixed HTTPS `CREATE_CLAIM_URL` in `supabase/functions/_shared/contact-request.ts`. Do not redirect that URL to a Preview or another service. If it is unavailable the processor must not create profiles.
3. Set the Worker's Events-only `CHMEETINGS_API_KEY`. Apply the Events cache migration to the intended production and Preview D1 databases separately. Do not rewrite applied contact migrations or expose historical submissions. The current contact flow does not use those tables.
4. In the production `kqdm` Worker's **Settings → Variables and Secrets**, create or update `CONTACT_SEND_TO` as a **Secret** containing one verified email address, without a display name or list. The `EMAIL` binding restricts the sender; the Worker uses only this secret for the recipient. A missing or invalid address stops submission before profile lookup or delivery. Verify the `notify.kqdm.org` sending domain. The `kqdm` Worker uses SQLite-backed `ContactGate` objects. `public/_headers` restricts browser API calls to the same origin.
5. Set the existing widget's **public** `VITE_TURNSTILE_SITE_KEY` in the production **Workers Builds** environment and rebuild. Set the matching `TURNSTILE_SECRET` only in the production Worker's secret store. Use exact production hostnames in `TURNSTILE_HOSTNAMES` (no local, wildcard or Preview hosts). Confirm the widget covers those domains. A missing key, unavailable verification service or incorrect action or host must prevent submission. Before release, verify a fresh token and rejection of replay after propagation, using an approved isolated destination with no live CRM or mail side effects.

### Worker Previews

After `npm ci`, `npm run deploy:preview` builds `dist/` before publishing the current branch with the locked Wrangler CLI. For a local packaging check without publishing, use `npm run build` then `npx wrangler deploy --dry-run`. The dry run checks the production package, not a hosted Preview's bindings.

[Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/) stores its commands separately from `wrangler.jsonc`. Configure the build command as `npm run build` and the non-production command as `npx wrangler preview --ignore-base-config`. Do not skip the build: the Preview uploads static assets from `dist/`.

Treat Preview URLs as public unless access controls are configured. The Preview uses the separate `kqdm-preview` D1 cache. Before publishing, inspect both **Previews Base** and the branch's latest deployment in Cloudflare. `--ignore-base-config` skips Base on creation, but [existing Preview secrets persist](https://developers.cloudflare.com/workers/previews/configuration/#secrets). Stop if either has production credentials, `CONTACT_SEND_TO`, the contact token, gate key, Turnstile secret, People key or a mail binding. Only a separate, read-only Events key is appropriate for Preview data.
