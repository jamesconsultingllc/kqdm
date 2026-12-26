import { useState, useEffect } from "react";
import { Menu, X } from "lucide-react";
import icon from "@/assets/kqdm-icon.svg.asset.json";

const navLinks = [
  { label: "Home", href: "#hero" },
  { label: "About", href: "#about" },
  { label: "Services", href: "#services" },
  { label: "Values", href: "#values" },
  { label: "Ministries", href: "#ministries" },
  { label: "Events", href: "#events" },
  { label: "Give", href: "https://www.zeffy.com/en-US/fundraising/donate-to-make-a-difference-10788" },
];

const Navbar = () => {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 40);
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <nav aria-label="Main navigation" className={`site-nav ${scrolled ? "is-scrolled" : ""}`}>
      <div className="page-shell flex items-center justify-between gap-6">
        <a href="#hero" className="brand-lockup" aria-label="Kings & Queens home">
          <img src={icon.url} alt="" className="brand-icon" />
          <span>
            <span className="brand-name">Kings & Queens</span>
            <span className="brand-subtitle">Deliverance Ministries</span>
          </span>
        </a>

        {/* Desktop */}
        <div className="hidden lg:flex items-center gap-6">
          {navLinks.map((link) => (
            <a
              key={link.label}
              href={link.href}
              target={link.label === "Give" ? "_blank" : undefined}
              rel={link.label === "Give" ? "noopener noreferrer" : undefined}
              className="nav-link"
            >
              {link.label}
            </a>
          ))}
          <a
            href="#contact"
            className="button-primary button-small"
          >
            Contact Us
          </a>
        </div>

        {/* Mobile toggle */}
        <button
          onClick={() => setMobileOpen(!mobileOpen)}
          className="lg:hidden text-primary p-2"
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileOpen}
          aria-controls="mobile-navigation"
        >
          {mobileOpen ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div id="mobile-navigation" className="lg:hidden bg-background border-t border-border px-6 py-6 space-y-4">
          {navLinks.map((link) => (
            <a
              key={link.label}
              href={link.href}
              target={link.label === "Give" ? "_blank" : undefined}
              rel={link.label === "Give" ? "noopener noreferrer" : undefined}
              onClick={() => setMobileOpen(false)}
              className="block nav-link py-1"
            >
              {link.label}
            </a>
          ))}
          <a
            href="#contact"
            onClick={() => setMobileOpen(false)}
            className="button-primary justify-center"
          >
            Contact Us
          </a>
        </div>
      )}
    </nav>
  );
};

export default Navbar;
