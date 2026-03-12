import { Heart, Users, Baby, HandHeart, Globe } from "lucide-react";

const ministries = [
  { icon: Baby, title: "Children & Youth Programs" },
  { icon: Heart, title: "Marriage & Family Ministry" },
  { icon: Users, title: "Pre-Marital & Couples Classes" },
  { icon: HandHeart, title: "Men's & Women's Ministries" },
  { icon: Globe, title: "Outreach Programs" },
];

const MinistriesSection = () => {
  return (
    <section id="ministries" className="py-24 bg-background">
      <div className="container mx-auto px-4 max-w-5xl">
        <div className="text-center mb-16">
          <p className="font-display italic text-secondary text-lg mb-2">Connect, Grow, and Serve</p>
          <h2 className="font-display text-4xl md:text-5xl font-bold text-foreground">
            Ministries for All Ages
          </h2>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {ministries.map((m) => (
            <div
              key={m.title}
              className="group border border-border rounded-lg p-6 hover:border-accent/50 hover:shadow-[var(--shadow-soft)] transition-all flex items-center gap-4"
            >
              <div className="w-12 h-12 rounded-full bg-accent/10 flex items-center justify-center shrink-0 group-hover:bg-accent/20 transition-colors">
                <m.icon className="text-secondary" size={22} />
              </div>
              <div>
                <h3 className="font-display text-lg font-semibold text-foreground">{m.title}</h3>
                <a href="#contact" className="font-body text-sm text-secondary hover:text-secondary/80 transition-colors">
                  Contact Us to Learn More →
                </a>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default MinistriesSection;
