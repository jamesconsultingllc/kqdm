# KQDM

https://kings-and-queens-deliverance-ministries-799.thechurchco.site/ This is my current website, I want to make a more polished one with the same content

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/bdded172-ce0b-4d08-b76a-1b12e4a7ab0c).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

Node.js 22.22.2+ or 24.15+ is required (Vite 8, Vitest 5, jsdom and Wrangler need it).

### Events API (ChMeetings)

The Events page reads `/api/events`, which the Cloudflare Worker in `worker/` serves. The Worker calls ChMeetings with the `CHMEETINGS_API_KEY` secret and returns only events marked **public**, for the next six months. Weekly repeating events (regular services) are left off; other repeating events show their next date. It keeps a shared copy in D1 for 15 minutes and serves the last good copy if ChMeetings fails. `npm run dev` runs Vite only, so `/api/events` doesn't work there.

To run the site and the API together:

1. Put the key in `.env.local`, which git ignores: `CHMEETINGS_API_KEY=<your key>`. Never put it in `.env` (committed) or give it a `VITE_` prefix (that would publish it in the site's JavaScript).
2. First time only, create the local database tables: `npx wrangler d1 migrations apply kqdm --local`.
3. Run `npm run dev:all` and open http://localhost:8080. Vite serves the site with hot reload, and forwards `/api/*` to the Worker on port 8787.

If Wrangler fails with `OTEL_EXPORTER_OTLP_PROTOCOL=grpc`, your terminal has OpenTelemetry settings that Wrangler's runtime rejects. Clear them for that session with `Get-ChildItem Env:OTEL_* | Remove-Item` (PowerShell).

For a full event image without navy bars, use a 16:9 landscape JPG, ideally 1920 × 1080 px. See the [event image prompt and cropping guide](.agents/skills/event-images/SKILL.md).

## Deploy (Cloudflare Workers)

The site deploys to the `kqdm` Worker as static assets, through Cloudflare Workers Builds:

- `wrangler.jsonc` serves `dist/` as a single-page app and turns on preview builds for non-production branches (`npx wrangler preview`).
- `public/_headers` sets the security headers, including the Content-Security-Policy. If `VITE_SUPABASE_URL` in `.env` changes, update the `connect-src` origin there as well, or the contact form will be blocked.

To try the production build locally with the same headers:

```sh
npm run build
npx wrangler dev
```
