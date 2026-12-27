import { Gift } from "lucide-react";
import { Link } from "react-router-dom";

const GiveSection = () => {
  return (
    <section id="give" className="section-space bg-cream give-section">
      <div className="page-shell max-w-3xl text-center">
        <div className="w-14 h-14 rounded bg-accent/25 flex items-center justify-center mx-auto mb-6">
          <Gift className="text-secondary" size={24} />
        </div>
        <h2 className="section-heading mb-5">
          Your Generosity <em>Changes Lives.</em>
        </h2>
        <p className="font-body text-muted-foreground text-lg mb-8 max-w-xl mx-auto">
          Give online, in person, or by mail. Thank you for your generosity in supporting the work of the Kingdom!
        </p>
        <Link
          to="/give"
          className="button-primary"
        >
          Explore ways to give
        </Link>
      </div>
    </section>
  );
};

export default GiveSection;
