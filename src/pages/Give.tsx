import { ArrowUpRight, Globe, HandHeart, Mail } from "lucide-react";
import PageHeader from "@/components/PageHeader";

const ZEFFY_FORM_URL = "https://www.zeffy.com/en-US/fundraising/donate-to-make-a-difference-10788";
// The /embed/ version of the same form. public/_headers must allow this origin in frame-src and payment.
const ZEFFY_EMBED_URL = "https://www.zeffy.com/en-US/embed/donation-form/donate-to-make-a-difference-10788";

const Give = () => (
  <>
    <PageHeader eyebrow="Give" title={<>Your Generosity <em>Changes Lives.</em></>} titleClassName="max-w-2xl">
      <div className="mt-10 grid md:grid-cols-[1fr_2fr] gap-6 md:gap-12">
        <h2 className="eyebrow items-start">Give and build God’s Kingdom</h2>
        <p className="text-primary-foreground/80 text-lg leading-relaxed max-w-2xl">
          At Kings & Queens Deliverance Ministries, your tithes and offerings help us reach the lost, equip believers, and develop leaders. Every gift, big or small, fuels life-changing ministry in our church, community, and beyond. Partner with us in spreading God’s glory and making an eternal impact.
        </p>
      </div>
    </PageHeader>

    <section aria-labelledby="giving-options" className="bg-cream section-space">
      <div className="page-shell">
        <p className="eyebrow mb-4">Every gift makes a difference</p>
        <h2 id="giving-options" className="section-heading mb-10">Ways <em>to Give.</em></h2>
        <article aria-labelledby="online-giving" className="grid lg:grid-cols-[2fr_3fr] rounded-lg overflow-hidden border border-border bg-card mb-6">
          <div className="bg-primary text-primary-foreground p-8 md:p-10">
            <Globe size={28} className="text-accent mb-8" aria-hidden="true" />
            <h3 id="online-giving" className="font-display text-3xl mb-4">Online Giving</h3>
            <p className="text-primary-foreground/80 leading-relaxed mb-4">Choose a one-time or monthly gift. Zeffy processes your payment securely and emails your receipt.</p>
            <p className="text-primary-foreground/80 leading-relaxed mb-8">If the form doesn’t load, or you’d like more room, open it on Zeffy’s site.</p>
            <a href={ZEFFY_FORM_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-3 bg-background text-primary rounded px-6 py-4 text-sm font-medium focus-visible:outline-primary-foreground">
              Give on Zeffy <ArrowUpRight size={18} aria-hidden="true" />
            </a>
            <p className="text-xs text-primary-foreground/70 mt-4">Opens in a new tab.</p>
          </div>
          <iframe
            src={ZEFFY_EMBED_URL}
            title="Donation form from Zeffy"
            allow="payment"
            loading="lazy"
            className="block w-full h-[760px] border-0"
          />
        </article>
        <div className="grid md:grid-cols-2 gap-6">
          <article className="bg-card border border-border rounded-lg p-8 md:p-10">
            <HandHeart size={28} className="text-secondary mb-8" aria-hidden="true" />
            <h3 className="font-display text-3xl mb-4">In-Person Giving</h3>
            <p className="text-muted-foreground leading-relaxed">Offer your tithes and offerings during any of our services.</p>
          </article>
          <article className="bg-card border border-border rounded-lg p-8 md:p-10">
            <Mail size={28} className="text-secondary mb-8" aria-hidden="true" />
            <h3 className="font-display text-3xl mb-4">Mail a Check</h3>
            <p className="text-muted-foreground leading-relaxed mb-5">Send your contribution to:</p>
            <address className="not-italic text-sm leading-relaxed">
              <span className="block font-medium mb-2">Kings & Queens Deliverance Ministries</span>
              <span className="text-muted-foreground">3806 Park Valley Ct<br />Arlington, TX 76017</span>
            </address>
          </article>
        </div>
      </div>
    </section>

    <section className="page-shell py-16 md:py-20">
      <blockquote className="font-display text-3xl md:text-4xl leading-snug md:leading-10 text-center max-w-3xl mx-auto text-primary">
        “When you give cheerfully, you plant seeds of hope, love, and transformation that God multiplies for His glory.”
      </blockquote>
    </section>
  </>
);

export default Give;