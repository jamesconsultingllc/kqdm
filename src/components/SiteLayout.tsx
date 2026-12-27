import { useEffect, useRef } from "react";
import { NavigationType, Outlet, useLocation, useNavigate, useNavigationType } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { pageTitle, siteName } from "@/components/site-navigation";

const legacySections: Record<string, string> = {
  "#about": "/about#about",
  "#values": "/about#values",
  "#services": "/services#services",
  "#ministries": "/services#ministries",
  "#events": "/events#events",
  "#give": "/give",
};

function focusHeading(main: HTMLElement | null) {
  const heading = main?.querySelector("h1") ?? null;
  heading?.focus({ preventScroll: true });
  heading?.scrollIntoView({ block: "nearest", behavior: "instant" });
  return heading;
}

const SiteLayout = () => {
  const { pathname, hash, key } = useLocation();
  const navigationType = useNavigationType();
  const navigate = useNavigate();
  const main = useRef<HTMLElement>(null);
  const pendingFocus = useRef<string | null>(null);
  const lastFocused = useRef<Element | null>(null);

  useEffect(() => {
    const remember = (event: FocusEvent) => {
      lastFocused.current = event.target instanceof Element ? event.target : null;
    };
    document.addEventListener("focusin", remember);
    return () => document.removeEventListener("focusin", remember);
  }, []);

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
    document.title = pageTitle(pathname);
    return () => { document.title = siteName; };
  }, [pathname]);

  useEffect(() => {
    const destination = pendingFocus.current;
    pendingFocus.current = null;
    if (hash) return;

    // Back/Forward replaces the page that held focus; land on the new heading rather than the document body.
    const focusLost = !document.activeElement || document.activeElement === document.body;
    const historyRemovedFocus = navigationType === NavigationType.Pop && focusLost && lastFocused.current?.isConnected === false;
    if (destination !== pathname && !historyRemovedFocus) return;

    const heading = focusHeading(main.current);
    if (!heading || !historyRemovedFocus) return;
    // The browser restores the entry's saved scroll position right after this history change, which can hide the
    // heading. Bring it back into view on the next frame, but only if the visitor hasn't moved focus.
    const frame = requestAnimationFrame(() => {
      if (document.activeElement === heading) heading.scrollIntoView({ block: "nearest", behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [key, pathname, hash, navigationType]);

  return (
    <div className="min-h-screen">
      <a
        href="#main-content"
        onClick={(event) => { if (focusHeading(main.current)) event.preventDefault(); }}
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-60 focus:rounded focus:bg-primary focus:px-4 focus:py-3 focus:text-sm focus:font-medium focus:text-primary-foreground"
      >
        Skip to main content
      </a>
      <Navbar onMobileKeyboardNavigate={(path) => { pendingFocus.current = path; }} />
      <main id="main-content" ref={main}><Outlet /></main>
      <Footer />
    </div>
  );
};

export default SiteLayout;