# Kings & Queens Deliverance Ministries

The KQDM website helps people find a church family and support its ministry. The giving metric is monthly donations completed on the church's Zeffy giving page from the site.

React Router shares one navigation and footer across public pages. Vite builds the site, and the Cloudflare Worker serves `dist/`, and the two same-origin site APIs.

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


## Contact

1. The browser posts JSON to `/api/contact`. The Worker checks the live origin, limits the body to 30,000 bytes, validates the fields and discards honeypots. It sends only the verification token, secret and Cloudflare client IP to [Turnstile Siteverify](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/). Verification must succeed for the `contact` action and the exact approved request hostname. No verification token goes to storage, ChMeetings or email.
2. `ContactGate` allows five verified submissions per rolling minute per IP and per normalized address. The objects use keyed names and store expiring admission timestamps and, for addresses, a pending-write flag. They never store contact details or messages.
3. The Worker calls ChMeetings directly with `CHMEETINGS_API_KEY` at the `CHMEETINGS_API` base URL, sending only first name, last name, email and optional phone. It searches People by email and checks the results for an exact, trimmed, case-insensitive match. It never edits existing profiles. After a complete lookup with no match, it creates a profile opted out of bulk email and text messages.
4. Cloudflare Email Sending sends the contact details, interests and message to the inboxes configured by the Worker secret `CONTACT_SEND_TO` from `website@notify.kqdm.org`, as a branded HTML message (styled after the KQDM Event Email Template in Canva) with a plain-text version. The visitor's address is the reply-to address. The public email link is independent of the submission inbox. No website database, queue or ChMeetings note holds the message. The browser receives no profile data.

Success means Cloudflare accepted the email, not that it reached the inbox. On failure the form keeps entries for a manual retry. Overlapping submissions for the same address share the profile operation, not the email. If the church enables Join Date, ChMeetings defaults a new person's date to today and its API cannot clear it.

ChMeetings has no atomic create-if-absent operation. Before creating a person, the address gate stores a pending flag. After an acknowledged or uncertain create (including a lost response), retries only look up the address until an exact match is visible. The flag survives restarts and does not expire with the rate limit. A failed lookup or a definite rejection of the create can be retried. If a manual retry completes a full lookup but still finds no match, the Worker sends the message with a private note asking ministry staff to check ChMeetings for a delayed, archived or merged record before adding anyone manually. Only an exact match clears the flag. External writers can still race the original lookup.

Local development, Previews and production run the same code; only configuration differs. Each retry needs a fresh token. Tests use synthetic profiles and mocked delivery; do not use real visitor data in tests.

### Local contact testing

`npm run dev:api` runs `wrangler dev --env development`. That environment accepts any request hostname (`TURNSTILE_HOSTNAMES` is `*`), calls the real ChMeetings API and sends mail through the remote Cloudflare Email Sending binding, so a local submission creates a real person and a real email. Use a test address you control and set `CONTACT_SEND_TO` to a test inbox. Wrangler must be logged in for the remote mail binding.

Put `CHMEETINGS_API_KEY`, `CONTACT_GATE_KEY`, `CONTACT_SEND_TO` and `TURNSTILE_SECRET` in the ignored `.env.local` (or `.dev.vars`; if it exists, Wrangler ignores `.env.local`). The dev server (`npm run dev`) does not read `.env.production`, so also set the public `VITE_TURNSTILE_SITE_KEY` in `.env.local`. Use a widget that allows your local hostname, or a matching pair of [Cloudflare dummy keys](https://developers.cloudflare.com/turnstile/troubleshooting/testing/). Never prefix a secret with `VITE_`. Vite also reads `.env.local` during builds, so never deploy a local build.
## Events

`GET /api/events` shows public events for the next six months. The API and the page use the church's local day (`America/Chicago`), even when a visitor is in a different time zone. The list skips weekly services and displays the next occurrence of other recurring events. To bound upstream requests, a refresh reads up to five pages of 100 events and checks up to 20 eligible recurring series. If either limit is exceeded or paging is inconsistent, it rejects the refresh instead of caching a partial calendar.

D1 caches the list for 15 minutes. When it expires, one `EventsRefresh` Durable Object makes a single refresh and overlapping requests wait for it, so concurrent visitors do not multiply ChMeetings calls (the key's quota is shared with Contact). After a failed refresh it waits at least a minute (longer if ChMeetings sends `Retry-After`, up to 15 minutes) before calling ChMeetings again. On refresh failure, the Worker can serve a non-cacheable copy up to one hour old. After that it returns 503. The visible page checks every five minutes and hides old cards if the server reports the calendar unavailable. To invalidate a snapshot after changing an event's visibility, remove just that row in the affected D1 database: `DELETE FROM api_cache WHERE key = 'chmeetings:public-events:v1';`. Previously fetched pages and browser caches can take up to five minutes to refresh.

For local Events development, set `CHMEETINGS_API_KEY` as above, then run `npx wrangler d1 migrations apply kqdm --local` and `npm run dev:all`. Without a key or cached result the API reports that events are unavailable. Never use a `VITE_` prefix for a secret.

Use a 16:9 landscape JPG, ideally 1920 × 1080 px. See the [event image prompt and cropping guide](.agents/skills/event-images/SKILL.md).

## Deployment

Use the platform secret stores, not the repository, browser bundle, shell arguments or logs.

1. Generate a random 32-byte value encoded as 64 hex characters and set it as `CONTACT_GATE_KEY` on the Worker. Keep it stable: changing it selects new gate objects and loses access to pending flags. Use a separate value for Previews.
2. Set `CHMEETINGS_API_KEY` on the Worker. The same key serves Events and People, so it needs parent-church `people:write` (includes read). A ministry-only key cannot create people. Do not grant delete or master access. `CHMEETINGS_API` in `wrangler.jsonc` is the base URL; the Worker adds each path.
3. Apply the Events cache migration to the intended production and Preview D1 databases separately. Do not rewrite applied contact migrations or expose historical submissions. The current contact flow does not use those tables.
4. In the production `kqdm` Worker's **Settings → Variables and Secrets**, create or update `CONTACT_SEND_TO` as a **Secret** containing one to five email addresses separated by commas, without display names. Each must be a verified destination address in Cloudflare Email Routing; the plan sends only to verified destinations, and an unverified one fails every send with `E_RECIPIENT_PLAN_RESTRICTED` in the Worker log. The `EMAIL` binding restricts the sender; the Worker uses only this secret for the recipient. A missing or invalid address stops submission before profile lookup or delivery. Verify the `notify.kqdm.org` sending domain. The `kqdm` Worker uses SQLite-backed `ContactGate` objects. `public/_headers` restricts browser API calls to the same origin.
5. The widget's **public** site key is committed as `VITE_TURNSTILE_SITE_KEY` in `.env.production`, so every production-mode build (Workers Builds or local) includes it; Vite builds it into the page, so it does not belong in `wrangler.jsonc`. Set the matching `TURNSTILE_SECRET` only in the production Worker's secret store. Use exact production hostnames in `TURNSTILE_HOSTNAMES` (no local, wildcard or Preview hosts). Confirm the widget covers those domains. A missing key, unavailable verification service or incorrect action or host must prevent submission. Before release, verify a fresh token and rejection of replay after propagation, using an approved isolated destination with no live CRM or mail side effects.

### Worker Previews

After `npm ci`, `npm run deploy:preview` builds `dist/` before publishing the current branch with the locked Wrangler CLI. For a local packaging check without publishing, use `npm run build` then `npx wrangler deploy --dry-run`. The dry run checks the production package, not a hosted Preview's bindings.

[Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/) stores its commands separately from `wrangler.jsonc`. Configure the build command as `npm run build` and the non-production command as `npx wrangler preview --ignore-base-config`. Do not skip the build: the Preview uploads static assets from `dist/`.

Treat Preview URLs as public unless access controls are configured. A Preview runs the real contact flow: it uses its own `ContactGate` namespace and the separate `kqdm-preview` D1 cache, but calls the real ChMeetings API and sends real mail to its `CONTACT_SEND_TO`. Previews are served at `https://<branch>.previews.kqdm.org` (a Preview-only custom domain in `wrangler.jsonc`) as well as `workers.dev`. Only `*.previews.kqdm.org` (one label) can submit Contact; the Turnstile widget's `kqdm.org` entry already covers its subdomains. Custom-domain Previews do not get the automatic `X-Robots-Tag: noindex` that `workers.dev` adds, so protect them with Cloudflare Access if they should stay private. A new Preview copies secrets from **Previews Base** when it is created; later Base changes do not reach existing Previews, so set a missing secret on the Preview with `npx wrangler preview secret put NAME --name <branch>`. Preview builds get the site key from `.env.production` like production.