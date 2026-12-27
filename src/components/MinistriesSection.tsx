import { Heart, Users, Baby, HandHeart, Globe } from "lucide-react";
import { Link } from "react-router-dom";

const ministries = [
  { icon: Baby, title: "Children & Youth Programs" },
  { icon: Heart, title: "Marriage & Family Ministry" },
  { icon: Users, title: "Pre-Marital & Couples Classes" },
  { icon: HandHeart, title: "Men's & Women's Ministries" },
  { icon: Globe, title: "Outreach Programs" },
];

const MinistriesSection = () => {
  return (
    <section id="ministries" className="section-space bg-background ministries-section">
      <div className="page-shell">
        <div className="mb-12">
          <p className="eyebrow mb-5">Connect, Grow, and Serve</p>
          <h2 tabIndex={-1} className="section-heading scroll-my-2">
            Ministries <em>for All Ages.</em>
          </h2>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {ministries.map((m) => (
            <div
              key={m.title}
              className="ministry-card group border border-border p-6 hover:border-secondary/50 hover:shadow-(--shadow-soft) transition-all flex items-center gap-4"
            >
              <div className="w-12 h-12 rounded bg-accent/20 flex items-center justify-center shrink-0 group-hover:bg-accent/35 transition-colors">
                <m.icon className="text-secondary" size={22} />
              </div>
              <div>
                <h3 className="font-display text-xl font-semibold text-foreground">{m.title}</h3>
                <Link to="/contact" className="inline-flex min-h-6 items-center font-body text-sm text-secondary hover:text-primary transition-colors">
                  Contact Us to Learn More →
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default MinistriesSection;
