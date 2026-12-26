import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Mail, Phone, MapPin, ArrowUpRight, CheckCircle2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { supabase } from "@/integrations/supabase/client";
import { contactSchema, contactInterests, type ContactInput } from "@/lib/contact-schema";

const Contact = () => {
  const [values, setValues] = useState<ContactInput>({ name: "", email: "", phone: "", message: "", interests: [], trap: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const mutation = useMutation({
    mutationFn: async (body: ContactInput) => {
      const { data, error } = await supabase.functions.invoke("submit-contact", { body });
      if (error || !data?.ok) throw new Error("We couldn’t save your message. Please try again or contact us by phone or email.");
    },
  });

  const update = (field: Exclude<keyof ContactInput, "interests">, value: string) => {
    setValues((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => ({ ...previous, [field]: "" }));
  };

  return (
    <>
      <header className="page-shell pt-12 pb-12 max-w-3xl">
        <p className="eyebrow mb-4">Let’s Connect</p>
        <h1 className="section-heading mb-6">Contact <em>Us.</em></h1>
        <p className="text-muted-foreground leading-relaxed text-lg">Whether you have a question, need prayer, or want to learn more about Kings & Queens Deliverance Ministries, we’re here for you. Our team is ready to serve, support, and walk alongside you on your spiritual journey.</p>
      </header>
      <section className="bg-card section-space">
        <div className="page-shell grid lg:grid-cols-[0.8fr_1.2fr] gap-12 lg:gap-20">
          <div>
            <p className="eyebrow mb-4">Get in Touch</p>
            <h2 className="section-heading mb-8">Reach Out <em>Anytime.</em></h2>
            <div className="space-y-7">
              <div className="flex gap-4"><Phone className="text-secondary shrink-0" size={22} /><div><h3 className="font-display text-2xl mb-1">Phone</h3><a href="tel:+16625075202" className="text-muted-foreground">662-507-5202</a></div></div>
              <div className="flex gap-4"><Mail className="text-secondary shrink-0" size={22} /><div><h3 className="font-display text-2xl mb-1">Email</h3><a href="mailto:faithfulc2001@gmail.com" className="text-muted-foreground break-all">faithfulc2001@gmail.com</a></div></div>
              <div className="flex gap-4"><MapPin className="text-secondary shrink-0" size={22} /><div><h3 className="font-display text-2xl mb-1">Find Us</h3><a href="https://maps.app.goo.gl/YdW7376kgwBUG5Bm9" target="_blank" rel="noopener noreferrer" className="text-muted-foreground">3806 Park Valley Ct<br />Arlington, Texas 76017</a></div></div>
            </div>
            <div className="border-t border-border mt-10 pt-7">
              <h3 className="font-display text-2xl mb-4">Join us in Person</h3>
              <ul className="text-muted-foreground text-sm space-y-3"><li>Sunday Service — 9:00 AM</li><li>Tuesday Morning Prayer — 6:00 AM</li><li>Wednesday Service — 7:00 PM</li></ul>
            </div>
          </div>
          <div className="border border-border rounded-lg bg-background p-6 md:p-10">
            <p className="eyebrow mb-4">Contact Form</p>
            <h2 className="font-display text-4xl mb-4">Send Us a Message</h2>
            <p className="text-muted-foreground leading-relaxed mb-8">Fill out the form below and let us know how we can serve you. Whether it’s a prayer request, testimony, or general inquiry, we are here to help.</p>
            {mutation.isSuccess ? (
              <div role="status" className="border border-border rounded p-6">
                <CheckCircle2 className="text-secondary mb-4" size={28} />
                <h3 className="font-display text-3xl mb-3">Thank you for reaching out.</h3>
                <p className="text-muted-foreground">Your message has been received by Kings & Queens Deliverance Ministries.</p>
                <button className="button-text mt-5" onClick={() => { mutation.reset(); setValues({ name: "", email: "", phone: "", message: "", interests: [], trap: "" }); }}>Send another message</button>
              </div>
            ) : (
              <form noValidate onSubmit={(event) => {
                event.preventDefault();
                if (mutation.isPending) return;
                const parsed = contactSchema.safeParse(values);
                if (!parsed.success) {
                  setErrors(Object.fromEntries(Object.entries(parsed.error.flatten().fieldErrors).map(([key, messages]) => [key, messages?.[0] || ""])));
                  return;
                }
                setErrors({});
                mutation.mutate(parsed.data);
              }} className="space-y-6">
                {([{ field: "name", label: "Name", type: "text", max: 100, auto: "name" }, { field: "email", label: "Email", type: "email", max: 255, auto: "email" }, { field: "phone", label: "Phone (optional)", type: "tel", max: 30, auto: "tel" }] as const).map(({ field, label, type, max, auto }) => (
                  <div key={field}>
                    <Label htmlFor={field}>{label}{field !== "phone" && " *"}</Label>
                    <Input id={field} name={field} type={type} autoComplete={auto} maxLength={max} required={field !== "phone"} value={values[field]} onChange={(e) => update(field, e.target.value)} aria-invalid={!!errors[field]} aria-describedby={errors[field] ? `${field}-error` : undefined} className="mt-2 h-12" />
                    {errors[field] && <p id={`${field}-error`} role="alert" className="text-destructive text-sm mt-2">{errors[field]}</p>}
                  </div>
                ))}
                <fieldset aria-describedby={errors.interests ? "interests-error" : undefined}>
                  <legend className="text-sm font-medium mb-4">Interested In: *</legend>
                  <div className="grid sm:grid-cols-2 gap-4">
                    {contactInterests.map((interest, index) => (
                      <div key={interest} className="flex items-center gap-3">
                        <Checkbox id={`interest-${index}`} checked={values.interests.includes(interest)} onCheckedChange={(checked) => {
                          setValues((previous) => ({ ...previous, interests: checked === true ? [...previous.interests, interest] : previous.interests.filter((item) => item !== interest) }));
                          setErrors((previous) => ({ ...previous, interests: "" }));
                        }} aria-invalid={!!errors.interests} />
                        <Label htmlFor={`interest-${index}`} className="leading-relaxed cursor-pointer">{interest}</Label>
                      </div>
                    ))}
                  </div>
                  {errors.interests && <p id="interests-error" role="alert" className="text-destructive text-sm mt-3">{errors.interests}</p>}
                </fieldset>
                <div>
                  <Label htmlFor="message">Message *</Label>
                  <Textarea id="message" name="message" required rows={6} maxLength={5000} value={values.message} onChange={(e) => update("message", e.target.value)} aria-invalid={!!errors.message} aria-describedby={errors.message ? "message-error" : undefined} className="mt-2" />
                  {errors.message && <p id="message-error" role="alert" className="text-destructive text-sm mt-2">{errors.message}</p>}
                </div>
                <div className="hidden" aria-hidden="true"><label htmlFor="website">Leave this empty</label><input id="website" tabIndex={-1} autoComplete="off" value={values.trap} onChange={(e) => update("trap", e.target.value)} /></div>
                {mutation.isError && <p role="alert" className="text-destructive text-sm">{mutation.error.message}</p>}
                <p className="text-muted-foreground text-xs">* Required fields</p>
                <button type="submit" disabled={mutation.isPending} className="button-primary disabled:opacity-60 disabled:cursor-not-allowed">{mutation.isPending ? "Sending…" : "Send message"}<ArrowUpRight size={18} /></button>
              </form>
            )}
          </div>
        </div>
      </section>
    </>
  );
};

export default Contact;