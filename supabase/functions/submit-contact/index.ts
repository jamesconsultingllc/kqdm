import { handleIdentity } from "./handler.ts";

Deno.serve((request) => handleIdentity(request, {
  token: Deno.env.get("CONTACT_PROCESSOR_TOKEN"),
  peopleKey: Deno.env.get("CHMEETINGS_PEOPLE_API_KEY"),
}));