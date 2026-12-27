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
    <section id="values" className="section-space bg-cream values-section">
      <div className="page-shell">
        <div className="grid md:grid-cols-2 gap-6 md:gap-20 items-end mb-14">
          <div>
          <p className="eyebrow mb-5">Our Mission and Core Values</p>
          <h2 tabIndex={-1} className="section-heading scroll-my-2">
            Guiding Principles<br /><em>for Every Life.</em>
          </h2>
          </div>
          <p className="text-muted-foreground leading-relaxed max-w-lg text-base md:text-lg md:leading-7">
            Our mission is to transform believers, equip workers, win the lost, and develop leaders.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-8 mb-16">
          {values.map((v) => (
            <div
              key={v.title}
              className="value-card"
            >
              <div className="value-icon w-12 h-12 bg-accent/25 flex items-center justify-center mb-6">
                <v.icon className="text-secondary" size={22} />
              </div>
              <h3 className="font-display text-3xl font-medium text-foreground mb-3">{v.title}</h3>
              <p className="text-muted-foreground leading-relaxed">{v.description}</p>
            </div>
          ))}
        </div>

        <blockquote className="max-w-3xl mx-auto text-center">
          <div className="w-12 h-px bg-secondary mx-auto mb-8" />
          <p className="font-display italic text-2xl md:text-3xl text-foreground/85 leading-snug md:leading-9">
            "At Kings & Queens Deliverance Ministries, we don't just gather — we set the captive free, transform lives, and lead every heart into the life-changing presence of the Holy Spirit."
          </p>
        </blockquote>
      </div>
    </section>
  );
};

export default ValuesSection;
