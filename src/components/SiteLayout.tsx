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

function focusHeading(heading: HTMLElement | null | undefined) {
  heading?.focus({ preventScroll: true });
  heading?.scrollIntoView({ block: "nearest", behavior: "instant" });
  return heading ?? null;
}

// A section's heading takes focus when it accepts it (tabIndex={-1}); otherwise the page heading does.
function destinationHeading(main: HTMLElement | null, section: HTMLElement | null) {
  const sectionHeading = section && main?.contains(section) ? section.querySelector<HTMLElement>("h1, h2, h3, h4, h5, h6") : null;
  return sectionHeading?.hasAttribute("tabindex") ? sectionHeading : main?.querySelector("h1");
}

// A keyboard-followed (click detail 0) same-site link in the page or footer that the router will navigate itself.
// The link usually unmounts with the old page, so focus moves to the destination instead of falling to the body.
function keyboardRouteLink(event: MouseEvent) {
  const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("main a[href], footer a[href]") : null;
  const plainClick = event.button === 0 && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey;
  const sameTab = !link?.target || link.target === "_self";
  return event.detail === 0 && plainClick && sameTab && link && !link.hasAttribute("download") &&
    link.origin === window.location.origin ? link : null;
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
    // As with a native link, keyboard users continue from the page or section they followed a link to.
    const followRouteLink = (event: MouseEvent) => {
      const link = keyboardRouteLink(event);
      if (link) pendingFocus.current = link.pathname + link.hash;
    };
    document.addEventListener("focusin", remember);
    document.addEventListener("click", followRouteLink, true);
    return () => {
      document.removeEventListener("focusin", remember);
      document.removeEventListener("click", followRouteLink, true);
    };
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
    const section = hash ? document.getElementById(hash.slice(1)) : null;
    const heading = destinationHeading(main.current, section);

    // Back/Forward replaces the page that held focus. Right after this history change the browser restores the entry's
    // scroll position and, for a section URL, clears focus, so land on the new heading on the next frame unless the
    // visitor has focused something else by then.
    const focusLost = () => !document.activeElement || document.activeElement === document.body;
    if (navigationType === NavigationType.Pop && focusLost() && lastFocused.current?.isConnected === false) {
      const frame = requestAnimationFrame(() => { if (focusLost()) focusHeading(heading); });
      return () => cancelAnimationFrame(frame);
    }

    if (destination !== pathname + hash) return;
    // Following the current section's link again returns to it, as a native same-page link does.
    section?.scrollIntoView({ behavior: "instant" });
    focusHeading(heading);
  }, [key, pathname, hash, navigationType]);

  return (
    <div className="min-h-screen">
      <a
        href="#main-content"
        onClick={(event) => { if (focusHeading(main.current?.querySelector("h1"))) event.preventDefault(); }}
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