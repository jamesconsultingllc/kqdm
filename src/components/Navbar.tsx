import { useState, useEffect, useRef, type MouseEvent } from "react";
import { Link, NavLink } from "react-router-dom";
import { Menu, X } from "lucide-react";
import iconUrl from "@/assets/kqdm-icon.svg";

const navLinks = [
  { label: "Home", href: "/" },
  { label: "About & Values", href: "/about" },
  { label: "Statement of Faith", href: "/statement-of-faith" },
  { label: "Services & Ministries", href: "/services" },
  { label: "Events", href: "/events" },
  { label: "Contact Us", href: "/contact" },
];

const Navbar = ({ onMobileKeyboardNavigate }: { onMobileKeyboardNavigate: (path: string) => void }) => {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);

  const activateMobileLink = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.detail === 0 && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
      onMobileKeyboardNavigate(event.currentTarget.pathname);
    }
    setMobileOpen(false);
  };

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 40);
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <nav
      aria-label="Main navigation"
      className={`site-nav ${scrolled ? "is-scrolled" : ""} ${mobileOpen ? "max-xl:flex max-xl:flex-col max-xl:max-h-dvh" : ""}`}
      onBlur={(event) => {
        // A pointer press can blur the toggle without focusing the link until click.
        if (mobileOpen && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
          setMobileOpen(false);
        }
      }}
      onKeyDown={(event) => {
        if (mobileOpen && event.key === "Escape") {
          event.preventDefault();
          setMobileOpen(false);
          toggle.current?.focus();
        }
      }}
    >
      <div className="page-shell flex shrink-0 items-center justify-between gap-6">
        <Link to="/" className="brand-lockup">
          <img src={iconUrl} alt="" className="brand-icon" />
          <span>
            <span className="brand-name">Kings & Queens</span>
            <span className="brand-subtitle">Deliverance Ministries</span>
          </span>
        </Link>

        {/* Desktop */}
        <div className="hidden xl:flex items-center gap-4">
          {navLinks.map((link) => (
            <NavLink
              key={link.label}
              to={link.href}
              end={link.href === "/"}
              className={({ isActive }) => `nav-link flex min-h-6 items-center ${isActive ? "font-semibold text-primary" : ""}`}
            >
              {link.label}
            </NavLink>
          ))}
          <NavLink
            to="/give"
            className="button-primary button-small"
          >
            Give
          </NavLink>
        </div>

        {/* Mobile toggle */}
        <button
          ref={toggle}
          onClick={() => setMobileOpen(!mobileOpen)}
          className="xl:hidden text-primary p-2"
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileOpen}
          aria-controls="mobile-navigation"
        >
          {mobileOpen ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div id="mobile-navigation" className="xl:hidden overflow-y-auto scroll-py-2 bg-background border-t border-border px-6 py-6 space-y-4">
          {navLinks.map((link) => (
            <NavLink
              key={link.label}
              to={link.href}
              end={link.href === "/"}
              onClick={activateMobileLink}
              className="block nav-link py-1"
            >
              {link.label}
            </NavLink>
          ))}
          <NavLink
            to="/give"
            onClick={activateMobileLink}
            className="button-primary justify-center"
          >
            Give
          </NavLink>
        </div>
      )}
    </nav>
  );
};

export default Navbar;
