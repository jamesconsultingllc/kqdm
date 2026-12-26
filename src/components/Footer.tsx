import icon from "@/assets/kqdm-icon.svg.asset.json";
import { Link } from "react-router-dom";

const Footer = () => {
  return (
    <footer className="bg-navy-dark text-primary-foreground py-16">
      <div className="page-shell">
        <div className="grid md:grid-cols-3 gap-12 mb-12">
          <div>
            <div className="flex items-center gap-3 mb-4">
              <img src={icon.url} alt="KQDM Logo" className="h-16 w-16 bg-background rounded-full p-1" />
              <span className="font-display text-2xl">Kings & Queens<span className="block font-body text-xs tracking-widest uppercase mt-1">Deliverance Ministries</span></span>
            </div>
            <p className="font-body text-primary-foreground/60 text-sm leading-relaxed">
              Kings & Queens Deliverance Ministries — Where the captives are set free.
            </p>
          </div>

          <div>
            <h4 className="font-display text-lg font-bold text-accent mb-4">Service Times</h4>
            <ul className="font-body text-primary-foreground/60 text-sm space-y-2">
              <li>Sunday — 9:00 AM</li>
              <li>Tuesday — 6:00 AM</li>
              <li>Wednesday — 7:00 PM</li>
            </ul>
          </div>

          <div>
            <h4 className="font-display text-lg font-bold text-accent mb-4">Quick Links</h4>
            <ul className="font-body text-primary-foreground/60 text-sm space-y-2">
              <li><Link to="/about" className="hover:text-accent transition-colors">About Us</Link></li>
              <li><Link to="/about#values" className="hover:text-accent transition-colors">Core Values</Link></li>
              <li><Link to="/statement-of-faith" className="hover:text-accent transition-colors">Statement of Faith</Link></li>
              <li><Link to="/services#ministries" className="hover:text-accent transition-colors">Ministries</Link></li>
              <li><Link to="/events" className="hover:text-accent transition-colors">Events</Link></li>
              <li><Link to="/contact" className="hover:text-accent transition-colors">Contact Us</Link></li>
              <li><a href="https://www.zeffy.com/en-US/fundraising/donate-to-make-a-difference-10788" target="_blank" rel="noopener noreferrer" className="hover:text-accent transition-colors">Give Online</a></li>
            </ul>
          </div>
        </div>

        <div className="border-t border-primary-foreground/15 pt-8 text-center">
          <p className="font-body text-primary-foreground/40 text-sm">
            © {new Date().getFullYear()} Kings & Queens Deliverance Ministries. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
