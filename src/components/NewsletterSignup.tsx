const NEWSLETTER_FORM_URL = "https://www.zeffy.com/en-US/newsletter-form/we-want-to-connect";
// The /embed/ version of the same form. public/_headers must allow this origin in frame-src.
const NEWSLETTER_EMBED_URL = "https://www.zeffy.com/en-US/embed/newsletter-form/we-want-to-connect";

const NewsletterSignup = () => (
  <section aria-labelledby="newsletter" className="grid lg:grid-cols-2 gap-8 lg:gap-16 items-start border-b border-primary-foreground/15 pb-10 mb-12">
    <div className="lg:pt-3">
      <h2 id="newsletter" className="font-display text-4xl mb-4">Stay connected</h2>
      <p className="text-primary-foreground/80 leading-relaxed mb-4">
        Get church news, events and encouragement by email. Enter your first name, last name and email address, then choose Submit.
      </p>
      <p className="text-primary-foreground/60 text-sm leading-relaxed">
        Zeffy manages our email list, and you can unsubscribe at any time.{" "}
        <a href={NEWSLETTER_FORM_URL} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-6 items-center text-accent underline underline-offset-4 focus-visible:outline-primary-foreground">
          Open the form in a new tab
        </a>
      </p>
    </div>
    {/* Sized to Zeffy's form, whose title takes two lines on the narrowest phones. Its error messages scroll inside. */}
    <iframe
      src={NEWSLETTER_EMBED_URL}
      title="Newsletter signup form from Zeffy"
      loading="lazy"
      className="block w-full h-[246px] min-[340px]:h-[214px] rounded-2xl border-0"
    />
  </section>
);

export default NewsletterSignup;
