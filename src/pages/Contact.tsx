import { useLayoutEffect, useRef, useState, type SubmitEvent } from "react";
import { Mail, Phone, MapPin, ArrowUpRight, CheckCircle2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { contactSchema, contactInterests, type ContactInput } from "@/lib/contact-schema";
import ContactTurnstile, { type ContactVerification } from "@/components/ContactTurnstile";
import PageHeader from "@/components/PageHeader";

const fields = [
  { field: "firstName", label: "First name", type: "text", max: 100, auto: "given-name" },
  { field: "lastName", label: "Last name", type: "text", max: 100, auto: "family-name" },
  { field: "email", label: "Email", type: "email", max: 255, auto: "email" },
  { field: "phone", label: "Phone (optional)", type: "tel", max: 30, auto: "tel" },
] as const;

const deliveryMessages = {
  unverified: "We couldn’t verify your submission. Your entries are still here: complete verification again, then select Send message to try again. You can also contact us by phone or email.",
  failed: "We couldn’t confirm your message was received. Your entries are still here. Complete verification again if prompted, then select Send message to retry. You can also contact us by phone or email.",
};

async function sendContact(body: ContactInput, token: string) {
  const response = await fetch("/api/contact", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, "cf-turnstile-response": token }),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(45_000),
  });
  if (response.status === 403) return "unverified";
  if (response.status !== 200 || response.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return "failed";
  }
  const result: unknown = await response.json();
  if (typeof result !== "object" || result === null || Object.keys(result).length !== 1) return "failed";
  if ("testVerified" in result && result.testVerified === true) return "tested";
  return "ok" in result && result.ok === true ? "sent" : "failed";
}

const Contact = () => {
  const [status, setStatus] = useState<"idle" | "invalid" | "sending" | "unverified" | "failed" | "tested" | "sent" | "reset">("idle");
  const [errors, setErrors] = useState<Partial<Record<keyof ContactInput, string>>>({});
  const form = useRef<HTMLFormElement>(null);
  const verification = useRef<ContactVerification>(null);
  const actions = useRef<HTMLDivElement>(null);
  const confirmation = useRef<HTMLHeadingElement>(null);
  const sending = status === "sending";

  useLayoutEffect(() => {
    if (status === "invalid") form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    if ((status === "failed" || status === "unverified" || status === "tested") && actions.current?.contains(document.activeElement)) {
      actions.current.scrollIntoView({ block: "nearest", behavior: "instant" });
    }
    if (status === "sent") confirmation.current?.focus();
    if (status === "reset") form.current?.querySelector<HTMLInputElement>("#firstName")?.focus();
  }, [status, errors]);

  const clearError = (field: keyof ContactInput) => {
    if (sending) return;
    setStatus("idle");
    if (errors[field]) setErrors((previous) => ({ ...previous, [field]: undefined }));
  };

  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (sending) return;

    // The server silently discards these submissions. Clear accidental autofill for a manual retry.
    const trap = event.currentTarget.elements.namedItem("trap");
    if (trap instanceof HTMLInputElement && trap.value) {
      trap.value = "";
      setStatus("failed");
      return;
    }

    const data = new FormData(event.currentTarget);
    data.delete("cf-turnstile-response");
    const parsed = contactSchema.safeParse({ ...Object.fromEntries(data), interests: data.getAll("interests") });
    if (!parsed.success) {
      const fieldErrors = parsed.error.flatten().fieldErrors;
      setErrors(Object.fromEntries(Object.entries(fieldErrors).map(([key, messages]) => [key, messages[0]])));
      setStatus(Object.keys(fieldErrors).some((field) => field !== "trap") ? "invalid" : "failed");
      return;
    }

    setErrors({});
    const token = verification.current?.takeToken();
    if (!token) {
      setStatus("idle");
      return;
    }
    setStatus("sending");
    try {
      setStatus(await sendContact(parsed.data, token));
    } catch {
      setStatus("failed");
    } finally {
      verification.current?.reset();
    }
  };

  return (
    <>
      <PageHeader eyebrow="Let’s Connect" title={<>Contact <em>Us.</em></>}>
        <p className="text-primary-foreground/80 leading-relaxed text-lg max-w-3xl mt-6">Whether you have a question, need prayer, or want to learn more about Kings & Queens Deliverance Ministries, we’re here for you. Our team is ready to serve, support, and walk alongside you on your spiritual journey.</p>
      </PageHeader>
      <section className="bg-card section-space">
        <div className="page-shell grid lg:grid-cols-[0.8fr_1.2fr] gap-12 lg:gap-20">
          <div>
            <p className="eyebrow mb-4">Get in Touch</p>
            <h2 className="section-heading mb-8">Reach Out <em>Anytime.</em></h2>
            <div className="space-y-7">
              <div className="flex gap-4"><Phone className="text-secondary shrink-0" size={22} /><div><h3 className="font-display text-2xl mb-1">Phone</h3><a href="tel:+16625075202" className="inline-block min-h-6 text-muted-foreground">662-507-5202</a></div></div>
              <div className="flex gap-4"><Mail className="text-secondary shrink-0" size={22} /><div><h3 className="font-display text-2xl mb-1">Email</h3><a href="mailto:info@kqdm.org" className="inline-block min-h-6 text-muted-foreground break-all">info@kqdm.org</a></div></div>
              <div className="flex gap-4"><MapPin className="text-secondary shrink-0" size={22} /><div><h3 className="font-display text-2xl mb-1">Find Us</h3><a href="https://maps.app.goo.gl/YdW7376kgwBUG5Bm9" target="_blank" rel="noopener noreferrer" className="text-muted-foreground">3806 Park Valley Ct<br />Arlington, Texas 76017</a></div></div>
            </div>
            <div className="border-t border-border mt-10 pt-7">
              <h3 className="font-display text-2xl mb-4">Join us in Person</h3>
              <ul className="text-muted-foreground text-sm space-y-3"><li>Sunday Service — 9:00 AM</li><li>Tuesday Morning Prayer — 6:00 AM</li><li>Wednesday Service — 7:00 PM</li></ul>
            </div>
          </div>
          <div className="min-w-0 border border-border rounded-lg bg-background p-6 md:p-10">
            <p className="eyebrow mb-4">Contact Form</p>
            <h2 className="font-display text-4xl mb-4">Send Us a Message</h2>
            <p className="text-muted-foreground leading-relaxed mb-8">Fill out the form below and let us know how we can serve you. Whether it’s a prayer request, testimony, or general inquiry, we are here to help.</p>
            {status === "sent" ? (
              <div className="border border-border rounded p-6">
                <CheckCircle2 className="text-secondary mb-4" size={28} aria-hidden="true" />
                <h3 ref={confirmation} tabIndex={-1} aria-describedby="contact-confirmation-description" className="font-display text-3xl mb-3">Thank you for reaching out.</h3>
                <p id="contact-confirmation-description" className="text-muted-foreground">Your message has been sent to Kings & Queens Deliverance Ministries.</p>
                <button className="button-text mt-5" onClick={() => setStatus("reset")}>Send another message</button>
              </div>
            ) : (
              <form ref={form} method="post" autoComplete="off" noValidate onSubmit={submit} className="contact-form space-y-6">
                <p className="text-muted-foreground text-sm">KQDM uses your contact details in ChMeetings to follow up. Your message and interests go only to the ministry’s email.</p>
                <p className="text-muted-foreground text-xs">* Required fields</p>
                <div className="grid sm:grid-cols-2 gap-6">
                  {fields.map(({ field, label, type, max, auto }) => (
                    <div key={field} className={field === "email" || field === "phone" ? "sm:col-span-2" : undefined}>
                      <Label htmlFor={field}>{label}{field !== "phone" && " *"}</Label>
                      <Input id={field} name={field} type={type} autoComplete={auto} maxLength={max} required={field !== "phone" && !sending}
                        onChange={() => clearError(field)}
                        readOnly={sending} aria-invalid={!!errors[field]} aria-describedby={errors[field] ? `${field}-error` : undefined} className="mt-2 h-12" />
                      {errors[field] && <p id={`${field}-error`} className="text-destructive text-sm mt-2">{errors[field]}</p>}
                    </div>
                  ))}
                </div>
                <fieldset disabled={sending} className="min-w-0">
                  <legend className="text-sm font-medium mb-4">Interested In: * (select at least one)</legend>
                  <div className="grid sm:grid-cols-2 gap-4">
                    {contactInterests.map((interest, index) => (
                      <div key={interest} className="flex items-center gap-3">
                        <input id={`interest-${index}`} type="checkbox" name="interests" value={interest} onChange={() => clearError("interests")}
                          aria-invalid={!!errors.interests} aria-describedby={errors.interests ? "interests-error" : undefined}
                          className="size-6 shrink-0 accent-primary cursor-pointer" />
                        <Label htmlFor={`interest-${index}`} className="leading-relaxed cursor-pointer">{interest}</Label>
                      </div>
                    ))}
                  </div>
                  {errors.interests && <p id="interests-error" className="text-destructive text-sm mt-3">{errors.interests}</p>}
                </fieldset>
                <div>
                  <Label htmlFor="message">Message *</Label>
                  <Textarea id="message" name="message" required={!sending} rows={6} maxLength={5000} readOnly={sending} onChange={() => clearError("message")}
                    aria-invalid={!!errors.message} aria-describedby={errors.message ? "message-error" : undefined} className="mt-2" />
                  {errors.message && <p id="message-error" className="text-destructive text-sm mt-2">{errors.message}</p>}
                </div>
                <div hidden><label htmlFor="website">Leave this empty</label><input id="website" name="trap" tabIndex={-1} autoComplete="off" maxLength={200} readOnly={sending} /></div>
                <ContactTurnstile ref={verification} />
                <div ref={actions} className="scroll-my-3">
                  <p role="status" className={status === "tested" ? "text-sm mb-6" : "sr-only"}>
                    {status === "tested" ? "Local verification passed. No message was sent." :
                      sending ? "Sending your message…" : status === "invalid" ? "Please correct the errors in the form." : ""}
                  </p>
                  <p role="alert" className="text-destructive text-sm not-empty:mb-6">
                    {status === "unverified" || status === "failed" ? deliveryMessages[status] : null}
                  </p>
                  <button type="submit" aria-disabled={sending} className="button-primary aria-disabled:cursor-wait">
                    {sending ? "Sending…" : "Send message"}<ArrowUpRight size={18} aria-hidden="true" />
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </section>
    </>
  );
};

export default Contact;