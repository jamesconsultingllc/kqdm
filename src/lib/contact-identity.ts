import { z } from "zod";

// The browser's CSP and the Worker runtime both prohibit dynamic code generation.
z.config({ jitless: true });

const nameField = (label: string) => z.string()
  .regex(/^[^\p{Cc}\p{Zl}\p{Zp}]*$/u, "Please remove line breaks and control characters.")
  .trim()
  .min(1, `Please enter your ${label}.`)
  .max(100, "Please use 100 characters or fewer.");

export const identitySchema = z.strictObject({
  firstName: nameField("first name"),
  lastName: nameField("last name"),
  email: z.string().trim().max(255, "Please use 255 characters or fewer.").toLowerCase().pipe(z.email("Please enter a valid email address.")),
  phone: z.string().regex(/^[0-9+().\p{Zs}-]*$/u, "Please enter a valid phone number.").trim().max(30, "Please use 30 characters or fewer.").default(""),
});

export type ContactIdentity = z.infer<typeof identitySchema>;
