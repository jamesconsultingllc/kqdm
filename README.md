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

## Deploy (Cloudflare Workers)

The site deploys to the `kqdm` Worker as static assets, through Cloudflare Workers Builds:

- `wrangler.jsonc` serves `dist/` as a single-page app and turns on preview builds for non-production branches (`npx wrangler preview`).
- `public/_headers` sets the security headers, including the Content-Security-Policy. If `VITE_SUPABASE_URL` in `.env` changes, update the `connect-src` origin there as well, or the contact form will be blocked.

To try the production build locally with the same headers:

```sh
npm run build
npx wrangler dev
```
