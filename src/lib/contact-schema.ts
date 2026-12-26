import { z } from "zod";

// The site's CSP (script-src 'self') blocks the new Function() that Zod's JIT relies on.
z.config({ jitless: true });

export const contactInterests = ["Planning A Visit", "Joining A Ministry", "Prayer Request", "Giving", "Joining an Event", "General Inquiry"] as const;

const nameField = (label: string) => z.string()
  .regex(/^[^\p{Cc}\p{Zl}\p{Zp}]*$/u, "Please remove line breaks and control characters.")
  .trim()
  .min(1, `Please enter your ${label}.`)
  .max(100, "Please use 100 characters or fewer.");

export const contactSchema = z.object({
  firstName: nameField("first name"),
  lastName: nameField("last name"),
  email: z.string().trim().email("Please enter a valid email address.").max(255, "Please use 255 characters or fewer."),
  phone: z.string().regex(/^[0-9+().\p{Zs}-]*$/u, "Please enter a valid phone number.").trim().max(30, "Please use 30 characters or fewer."),
  message: z.string().trim().min(1, "Please enter your message.").max(5000, "Please use 5,000 characters or fewer."),
  interests: z.array(z.enum(contactInterests)).min(1, "Please select at least one interest.").max(6).refine((items) => new Set(items).size === items.length, "Please select each interest only once."),
  trap: z.string().max(200).default(""),
});

export type ContactInput = z.infer<typeof contactSchema>;