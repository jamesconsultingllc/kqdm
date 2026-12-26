import { useEffect, useRef } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

const legacySections: Record<string, string> = {
  "#about": "/about#about",
  "#values": "/about#values",
  "#services": "/services#services",
  "#ministries": "/services#ministries",
  "#events": "/events#events",
  "#give": "/give",
};

const SiteLayout = () => {
  const { pathname, hash, key } = useLocation();
  const navigate = useNavigate();
  const main = useRef<HTMLElement>(null);
  const pendingFocus = useRef<string | null>(null);

  useEffect(() => {
    if (hash === "#contact") {
      navigate("/contact", { replace: true });
      return;
    }
    if (pathname === "/" && legacySections[hash]) {
      navigate(legacySections[hash], { replace: true });
      return;
    }
    const element = hash ? document.getElementById(hash.slice(1)) : null;
    if (element) element.scrollIntoView({ behavior: "instant" });
    else window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname, hash, navigate]);

  useEffect(() => {
    const destination = pendingFocus.current;
    pendingFocus.current = null;
    if (destination !== pathname || hash) return;

    const heading = main.current?.querySelector("h1");
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [key, pathname, hash]);

  return (
    <div className="min-h-screen">
      <Navbar onMobileKeyboardNavigate={(path) => { pendingFocus.current = path; }} />
      <main ref={main}><Outlet /></main>
      <Footer />
    </div>
  );
};

export default SiteLayout;