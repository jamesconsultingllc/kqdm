# Project architecture

- Keep public website pages under one React Router layout with shared navigation and footer, so page links and branding stay consistent.
- The browser calls only same-origin `/api/contact` and `/api/events` for site data. Only the public Turnstile site key, script and frame belong in the contact UI. Never ship service credentials, CRM clients or private endpoints to the browser.
- Require server-side Turnstile verification for the `contact` action and the exact approved site hostname before admission, profile access or email. Keep verification responses out of logs, storage, profiles and mail. Use a fresh token for every retry.
- Validate contact input at the Worker. Only first name, last name, email and optional phone go to ChMeetings. Match normalized email exactly, create only after a complete lookup and never edit an existing profile. The Worker calls ChMeetings directly; no other service stores or processes contact submissions.
- Send messages and interests only to the single inbox in the production Worker secret `CONTACT_SEND_TO` via Cloudflare Email Sending. Never take the destination from the client or fall back to the public contact address. Never store or log submissions or put them in a profile. Require email acceptance before confirming success to a visitor. Use synthetic profiles and mocked delivery for tests.
- Embed Zeffy forms as frames, never through Zeffy's script. They are separate from the contact form, and the Worker never handles their data.
- D1 caches public Events only. One server-side `CHMEETINGS_API_KEY` and the `CHMEETINGS_API` base URL serve both Events and People; local, Preview and production differ only in configuration. Preserve applied migrations.

## Development

Use npm and the committed lockfile. Run `npm run typecheck` to regenerate Worker types, `npm test` for site and Worker tests, and `npm run test:e2e` for the browser and accessibility checks. See [development and deployment instructions](README.md).

## Event images

When writing a prompt, generating, cropping or checking an Events page image, follow the [event image skill](.agents/skills/event-images/SKILL.md). Target 1920 × 1080 px (16:9) with text readable at phone size. Prepare the image for ChMeetings, not for a commit.