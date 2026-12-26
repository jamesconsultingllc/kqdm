import { useState, useEffect } from "react";
import { Link, NavLink } from "react-router-dom";
import { Menu, X } from "lucide-react";
import icon from "@/assets/kqdm-icon.svg.asset.json";

const navLinks = [
  { label: "Home", href: "/" },
  { label: "About & Values", href: "/about" },
  { label: "Services & Ministries", href: "/services" },
  { label: "Events", href: "/events" },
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
        <Link to="/" className="brand-lockup" aria-label="Kings & Queens home">
          <img src={icon.url} alt="" className="brand-icon" />
          <span>
            <span className="brand-name">Kings & Queens</span>
            <span className="brand-subtitle">Deliverance Ministries</span>
          </span>
        </Link>

        {/* Desktop */}
        <div className="hidden lg:flex items-center gap-6">
          {navLinks.map((link) => (
            <NavLink
              key={link.label}
              to={link.href}
              end={link.href === "/"}
              className={({ isActive }) => `nav-link ${isActive ? "font-semibold text-primary" : ""}`}
            >
              {link.label}
            </NavLink>
          ))}
          <a href="https://www.zeffy.com/en-US/fundraising/donate-to-make-a-difference-10788" target="_blank" rel="noopener noreferrer" className="nav-link">Give</a>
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
            <NavLink
              key={link.label}
              to={link.href}
              end={link.href === "/"}
              onClick={() => setMobileOpen(false)}
              className="block nav-link py-1"
            >
              {link.label}
            </NavLink>
          ))}
          <a href="https://www.zeffy.com/en-US/fundraising/donate-to-make-a-difference-10788" target="_blank" rel="noopener noreferrer" onClick={() => setMobileOpen(false)} className="block nav-link py-1">Give</a>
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
