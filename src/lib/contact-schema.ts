import { z } from "zod";

// The site's CSP (script-src 'self') blocks the new Function() that Zod's JIT relies on.
z.config({ jitless: true });

export const contactInterests = ["Planning A Visit", "Joining A Ministry", "Prayer Request", "Giving", "Joining an Event", "General Inquiry"] as const;

export const contactSchema = z.object({
  name: z.string().trim().min(1, "Please enter your name.").max(100, "Please use 100 characters or fewer."),
  email: z.string().trim().email("Please enter a valid email address.").max(255, "Please use 255 characters or fewer."),
  phone: z.string().trim().max(30, "Please use 30 characters or fewer.").regex(/^[0-9+().\s-]*$/, "Please enter a valid phone number."),
  message: z.string().trim().min(1, "Please enter your message.").max(5000, "Please use 5,000 characters or fewer."),
  interests: z.array(z.enum(contactInterests)).min(1, "Please select at least one interest.").max(6).refine((items) => new Set(items).size === items.length, "Please select each interest only once."),
  trap: z.string().max(200).default(""),
});

export type ContactInput = z.infer<typeof contactSchema>;