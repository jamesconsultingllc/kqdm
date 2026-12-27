import { handleContact } from "./contact";
import { handleEvents } from "./events";
import { errorResponse } from "./http";

export { ContactGate } from "./contact-gate";
export { EventsRefresh } from "./events-refresh";

export default {
  async fetch(request, env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === "/api/contact") return handleContact(request, env);
    if (pathname === "/api/events") return handleEvents(request, env);
    if (pathname.startsWith("/api/")) return errorResponse(request, 404, "Not found.");
    // run_worker_first only sends /api/* here; anything else falls back to the static site.
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
