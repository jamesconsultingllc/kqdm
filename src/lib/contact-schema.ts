import { z } from "zod";
import { identitySchema } from "../../supabase/functions/_shared/contact-identity";

export const contactInterests = ["Planning A Visit", "Joining A Ministry", "Prayer Request", "Giving", "Joining an Event", "General Inquiry"] as const;

export const contactSchema = identitySchema.extend({
  message: z.string().trim().min(1, "Please enter your message.").max(5000, "Please use 5,000 characters or fewer."),
  interests: z.array(z.enum(contactInterests)).min(1, "Please select at least one interest.").max(6).refine((items) => new Set(items).size === items.length, "Please select each interest only once."),
  trap: z.string().max(200).default(""),
});

export type ContactInput = z.infer<typeof contactSchema>;