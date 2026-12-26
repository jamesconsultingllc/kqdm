import { ArrowUpRight } from "lucide-react";

const services = [
  { day: "Sunday", time: "9:00 AM", description: "Sunday Worship Service" },
  { day: "Tuesday", time: "6:00 AM", description: "Tuesday Morning Prayer" },
  { day: "Wednesday", time: "7:00 PM", description: "Wednesday Bible Study" },
];

const ServicesSection = () => {
  return (
    <section id="services" className="section-space services-section text-primary-foreground">
      <div className="page-shell">
        <div className="grid md:grid-cols-2 gap-6 md:gap-20 items-end mb-12">
          <div><p className="eyebrow text-accent mb-5">Join us in worship</p>
          <h2 className="section-heading">Experience<br /><em>God's Glory.</em></h2></div>
        <p className="text-primary-foreground/75 leading-relaxed max-w-lg">
          Worship with us and experience life-changing encounters with the Holy Spirit. Our services are designed for every age, from children to adults.
        </p>
        </div>
        <div className="grid sm:grid-cols-3 gap-4">
          {services.map((s, index) => (
            <div
              key={s.day}
              className="service-card"
            >
              <div className="flex justify-between items-center mb-8"><span className="service-number">0{index + 1}</span><ArrowUpRight size={20} className="text-accent" /></div>
              <h3 className="font-display text-3xl mb-2">{s.day}</h3>
              <p className="text-accent text-2xl mb-4">{s.time}</p>
              <p className="text-primary-foreground/65 text-sm">{s.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default ServicesSection;
