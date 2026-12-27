import logoUrl from "@/assets/kqdm-logo.svg";
import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";

const AboutSection = () => {
  return (
    <section id="about" className="section-space bg-card">
      <div className="page-shell">
        <div className="grid md:grid-cols-[0.8fr_1.2fr] gap-12 lg:gap-24 items-center">
          <div className="about-brand-panel">
            <img src={logoUrl} alt="Kings & Queens Deliverance Ministries — Where the Captives Are Set Free" width={1200} height={1050} className="w-full max-w-sm mx-auto" loading="lazy" />
          </div>
          <div>
            <p className="eyebrow mb-5">Who we are</p>
            <h2 className="section-heading mb-6">
              Transforming Lives,<br /><em>Building Believers.</em>
            </h2>
            <p className="text-muted-foreground leading-relaxed text-base md:text-lg md:leading-7">
              Kings & Queens Deliverance Ministries is a ministry of faithful servants, united as a family to build the Kingdom of God here on earth. We are fierce, dedicated warriors on the front line of spiritual battles, bringing lost souls to Christ. Our mission is to house the glory, embrace our community with God's standard, and lead people into life-changing encounters with the Holy Spirit.
            </p>
            <Link to="/about#values" className="button-text mt-7">Our mission & values <ArrowUpRight size={18} /></Link>
          </div>
        </div>
      </div>
    </section>
  );
};

export default AboutSection;
