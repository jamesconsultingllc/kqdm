import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import HeroSection from "@/components/HeroSection";
import ServicesSection from "@/components/ServicesSection";
import GiveSection from "@/components/GiveSection";

const pages = [
  { to: "/about", title: "About & Values", text: "Our mission is to transform believers, equip workers, win the lost, and develop leaders." },
  { to: "/services#ministries", title: "Services & Ministries", text: "Connect, grow, and serve through ministries for all ages." },
  { to: "/events", title: "Events", text: "Stay connected and join us." },
];

const Index = () => {
  return (
    <>
      <HeroSection />
      <section className="section-space bg-card">
        <div className="page-shell">
          <p className="eyebrow mb-5">Discover our ministry</p>
          <h2 className="section-heading mb-10">Find your <em>place here.</em></h2>
          <div className="grid md:grid-cols-3 gap-5">
            {pages.map((page) => (
              <Link key={page.to} to={page.to} className="border border-border rounded p-7 flex flex-col hover:border-secondary transition-colors">
                <h3 className="font-display text-3xl mb-4">{page.title}</h3>
                <p className="text-muted-foreground leading-relaxed mb-6">{page.text}</p>
                <span className="button-text mt-auto self-start">Explore <ArrowUpRight size={18} /></span>
              </Link>
            ))}
          </div>
        </div>
      </section>
      <ServicesSection />
      <GiveSection />
    </>
  );
};

export default Index;
