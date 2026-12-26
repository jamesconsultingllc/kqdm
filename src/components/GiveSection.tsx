import { Gift } from "lucide-react";

const GiveSection = () => {
  return (
    <section id="give" className="section-space bg-cream give-section">
      <div className="page-shell max-w-3xl text-center">
        <div className="w-14 h-14 rounded bg-accent/25 flex items-center justify-center mx-auto mb-6">
          <Gift className="text-secondary" size={24} />
        </div>
        <h2 className="section-heading mb-5">
          Give <em>Online.</em>
        </h2>
        <p className="font-body text-muted-foreground text-lg mb-8 max-w-xl mx-auto">
          Giving online is safe and easy. Thank you for your generosity in supporting the work of the Kingdom!
        </p>
        <a
          href="https://www.zeffy.com/en-US/fundraising/donate-to-make-a-difference-10788"
          target="_blank"
          rel="noopener noreferrer"
          className="button-primary"
        >
          Give now
        </a>
      </div>
    </section>
  );
};

export default GiveSection;
