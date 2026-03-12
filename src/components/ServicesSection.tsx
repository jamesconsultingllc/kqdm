import { Clock } from "lucide-react";

const services = [
  { day: "Sunday", time: "9:00 AM", description: "Sunday Worship Service" },
  { day: "Tuesday", time: "6:00 AM", description: "Tuesday Morning Prayer" },
  { day: "Wednesday", time: "7:00 PM", description: "Wednesday Bible Study" },
];

const ServicesSection = () => {
  return (
    <section id="services" className="py-24 bg-navy text-primary-foreground">
      <div className="container mx-auto px-4 text-center max-w-5xl">
        <p className="font-display italic text-accent text-lg mb-2">Join us in worship</p>
        <h2 className="font-display text-4xl md:text-5xl font-bold mb-4">
          Experience God's Glory
        </h2>
        <p className="font-body text-primary-foreground/70 max-w-2xl mx-auto mb-16 text-lg">
          Worship with us and experience life-changing encounters with the Holy Spirit. Our services are designed for every age, from children to adults.
        </p>

        <div className="grid sm:grid-cols-3 gap-6">
          {services.map((s) => (
            <div
              key={s.day}
              className="bg-navy-light/50 border border-gold/20 rounded-lg p-8 hover:border-accent/50 transition-all group"
            >
              <Clock className="mx-auto mb-4 text-accent" size={28} />
              <h3 className="font-display text-2xl font-bold mb-1">{s.day}</h3>
              <p className="font-body text-accent font-semibold text-xl mb-2">{s.time}</p>
              <p className="font-body text-primary-foreground/60 text-sm">{s.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default ServicesSection;
