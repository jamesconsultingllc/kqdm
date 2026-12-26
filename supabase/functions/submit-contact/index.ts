import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { notifyOwner } from "npm:@lovable.dev/email-js@0.12.0";

const schema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(255),
  phone: z.string().trim().max(30).regex(/^[0-9+().\s-]*$/).default(""),
  message: z.string().trim().min(1).max(5000),
  interests: z.array(z.enum(["Planning A Visit", "Joining A Ministry", "Prayer Request", "Giving", "Joining an Event", "General Inquiry"])).min(1).max(6).refine((items) => new Set(items).size === items.length),
  trap: z.string().max(200).default(""),
});

const respond = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

// Public contact form: no sign-in needed; no private data is returned.
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return respond({ error: "Method not allowed" }, 405);
  try {
    const raw = await req.text();
    if (raw.length > 30000) return respond({ error: "Message is too large" }, 413);
    let input: unknown;
    try { input = JSON.parse(raw); } catch { return respond({ error: "Invalid request" }, 400); }
    const parsed = schema.safeParse(input);
    if (!parsed.success) return respond({ error: parsed.error.flatten().fieldErrors }, 400);
    const { name, email, phone, message, interests, trap } = parsed.data;
    const id = crypto.randomUUID();
    const client = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { error } = await client.from("contact_submissions").insert({ id, name, email, phone, message, interests });
    if (error) return respond({ error: "Unable to save your message" }, 500);
    if (!trap) {
      try {
        const result = await notifyOwner({ subject: "New ministry contact message", text: `Name: ${name}\nEmail: ${email}\nPhone: ${phone || "Not provided"}\nInterested In: ${interests.join(", ")}\n\n${message}`, replyTo: email }, { apiKey: Deno.env.get("LOVABLE_API_KEY"), idempotencyKey: `contact-${id}` });
        console.log("owner notification", JSON.stringify(result));
      } catch { console.error("Owner notification could not complete"); }
    }
    return respond({ ok: true });
  } catch { return respond({ error: "Unable to process your message" }, 500); }
});