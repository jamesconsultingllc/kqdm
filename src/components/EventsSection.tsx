import { Calendar } from "lucide-react";

const events = [
  {
    title: "Example Event",
    date: "March 19, 2035 — 10:47 AM",
    image: "https://res.cloudinary.com/thechurchcov3production/image/fetch/f_auto/https://media.thechurchcoassets.com/networks/1/498effba-ae50-4e67-a648-285697aef163-617b5144dc6eb-photo-1577372570570-fe08f7adc27bw2200__postcard__.webp",
  },
  {
    title: "Another Example Event",
    date: "March 19, 2035 — 10:47 AM",
    image: "https://res.cloudinary.com/thechurchcov3production/image/fetch/f_auto/https://media.thechurchcoassets.com/networks/1/32b13b7d-3e3c-43d9-9084-153e4f2a80af-terren-hurst-9Zh7l2A7Woo-unsplash__postcard__.webp",
  },
  {
    title: "Christmas Eve",
    date: "December 23, 2035 — 8:47 PM",
    image: "https://res.cloudinary.com/thechurchcov3production/image/fetch/f_auto/https://media.thechurchcoassets.com/networks/1/22b053db-c2bc-40db-9b17-9bb75e1bdd92-adrianna-geo-RjDXjv3VXe4-unsplash-1__postcard__.webp",
  },
];

const EventsSection = () => {
  return (
    <section id="events" className="py-24 bg-navy text-primary-foreground">
      <div className="container mx-auto px-4 max-w-6xl">
        <div className="text-center mb-16">
          <p className="font-display italic text-accent text-lg mb-2">Upcoming Events</p>
          <h2 className="font-display text-4xl md:text-5xl font-bold">
            Stay Connected & Join Us
          </h2>
        </div>

        <div className="grid md:grid-cols-3 gap-8">
          {events.map((event) => (
            <div
              key={event.title}
              className="bg-navy-light/40 rounded-xl overflow-hidden border border-gold/10 hover:border-accent/30 transition-all group"
            >
              <div className="overflow-hidden h-48">
                <img
                  src={event.image}
                  alt={event.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
              </div>
              <div className="p-6">
                <h3 className="font-display text-xl font-bold mb-2">{event.title}</h3>
                <div className="flex items-center gap-2 text-primary-foreground/60">
                  <Calendar size={14} />
                  <span className="font-body text-sm">{event.date}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default EventsSection;
