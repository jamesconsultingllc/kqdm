import heroBg from "@/assets/hero-bg.jpg";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";

const HeroSection = () => {
  return (
    <section id="hero" className="hero-section">
      <div className="page-shell hero-grid">
        <div className="hero-copy">
          <p className="eyebrow"><span className="eyebrow-line" /> Welcome to our family</p>
          <h1>Kings <span className="hero-amp">&</span> Queens<span className="hero-title-sub">Deliverance Ministries</span></h1>
          <p className="hero-tagline">Where the captives<br />are set <em>free.</em></p>
          <p className="hero-description">Welcome, we greet you in the name of our Lord and Savior Jesus Christ.</p>
          <div className="flex flex-wrap gap-4 items-center">
            <Link to="/services" className="button-primary">Join us this Sunday <ArrowUpRight size={18} /></Link>
            <a href="https://www.zeffy.com/en-US/fundraising/donate-to-make-a-difference-10788" target="_blank" rel="noopener noreferrer" className="button-text">Give now <ArrowUpRight size={17} /></a>
          </div>
          <Link to="/about" className="hero-discover"><span><ArrowDown size={16} /></span> Discover our ministry</Link>
        </div>
        <div className="hero-image-wrap">
          <img src={heroBg} alt="Sunlight breaking over a peaceful mountain landscape" className="hero-image" />
          <div className="hero-image-shade" />
          <div className="hero-image-caption"><span className="eyebrow text-primary-foreground/80">Rooted in faith. United in love.</span><p>A place to belong.<br />A life transformed.</p></div>
          <div className="hero-image-note"><span className="note-dot" /> Faith. Family. Freedom.</div>
        </div>
      </div>
    </section>
  );
};

export default HeroSection;
