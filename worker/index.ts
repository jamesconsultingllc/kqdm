import { CREATE_CLAIM_URL } from "../supabase/functions/_shared/contact-request";
import { handleContact } from "./contact";
import { handleCreateClaim } from "./contact-gate";
import { handleEvents } from "./events";
import { errorResponse } from "./http";

export { ContactGate } from "./contact-gate";

export default {
  async fetch(request, env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (request.url === CREATE_CLAIM_URL) return handleCreateClaim(request, env.CONTACT_GATE);
    if (pathname === "/api/contact") return handleContact(request, env);
    if (pathname === "/api/events") return handleEvents(request, env);
    if (pathname.startsWith("/api/")) return errorResponse(request, 404, "Not found.");
    // run_worker_first only sends /api/* here; anything else falls back to the static site.
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
