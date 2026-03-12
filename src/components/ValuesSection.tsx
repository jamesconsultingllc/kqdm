import { Award, BookOpen, Shield } from "lucide-react";

const values = [
  {
    icon: Award,
    title: "Honor",
    description: "We value every person and serve them with respect.",
  },
  {
    icon: BookOpen,
    title: "Truth",
    description: "God's truth has the power to set people free, and we are faithful to His Word.",
  },
  {
    icon: Shield,
    title: "Integrity",
    description: "We live biblically based moral and ethical principles, in public and in private.",
  },
];

const ValuesSection = () => {
  return (
    <section id="values" className="py-24 bg-cream">
      <div className="container mx-auto px-4 max-w-6xl">
        <div className="text-center mb-16">
          <p className="font-display italic text-secondary text-lg mb-2">Our Mission and Core Values</p>
          <h2 className="font-display text-4xl md:text-5xl font-bold text-foreground mb-4">
            Guiding Principles for Every Life
          </h2>
          <p className="font-body text-muted-foreground max-w-2xl mx-auto text-lg">
            Our mission is to transform believers, equip workers, win the lost, and develop leaders.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-8 mb-16">
          {values.map((v) => (
            <div
              key={v.title}
              className="bg-card rounded-xl p-8 text-center shadow-[var(--shadow-card)] hover:-translate-y-1 transition-transform"
            >
              <div className="w-14 h-14 rounded-full bg-accent/15 flex items-center justify-center mx-auto mb-5">
                <v.icon className="text-secondary" size={26} />
              </div>
              <h3 className="font-display text-2xl font-bold text-foreground mb-3">{v.title}</h3>
              <p className="font-body text-muted-foreground">{v.description}</p>
            </div>
          ))}
        </div>

        <blockquote className="max-w-3xl mx-auto text-center">
          <div className="w-12 h-1 bg-accent rounded-full mx-auto mb-6" />
          <p className="font-display italic text-xl md:text-2xl text-foreground/80 leading-relaxed">
            "At Kings & Queens Deliverance Ministries, we don't just gather — we set the captive free, transform lives, and lead every heart into the life-changing presence of the Holy Spirit."
          </p>
        </blockquote>
      </div>
    </section>
  );
};

export default ValuesSection;
