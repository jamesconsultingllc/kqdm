import { useEffect } from "react";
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
  const { pathname, hash } = useLocation();
  const navigate = useNavigate();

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

  return (
    <div className="min-h-screen">
      <Navbar />
      <main><Outlet /></main>
      <Footer />
    </div>
  );
};

export default SiteLayout;