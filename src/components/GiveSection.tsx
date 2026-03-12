import { Gift } from "lucide-react";

const GiveSection = () => {
  return (
    <section id="give" className="py-24 bg-cream">
      <div className="container mx-auto px-4 max-w-3xl text-center">
        <div className="w-16 h-16 rounded-full bg-accent/15 flex items-center justify-center mx-auto mb-6">
          <Gift className="text-secondary" size={30} />
        </div>
        <h2 className="font-display text-4xl md:text-5xl font-bold text-foreground mb-4">
          Give Online
        </h2>
        <p className="font-body text-muted-foreground text-lg mb-8 max-w-xl mx-auto">
          Giving online is safe and easy. Thank you for your generosity in supporting the work of the Kingdom!
        </p>
        <a
          href="https://kings-and-queens-deliverance-ministries-799.thechurchco.site/give"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-block font-body font-semibold px-10 py-4 rounded-md bg-accent text-accent-foreground hover:bg-accent/90 transition-all shadow-gold text-sm"
        >
          GIVE NOW
        </a>
      </div>
    </section>
  );
};

export default GiveSection;
