export const siteName = "Kings & Queens Deliverance Ministries";

export const navLinks = [
  { label: "Home", href: "/" },
  { label: "About & Values", href: "/about" },
  { label: "Statement of Faith", href: "/statement-of-faith" },
  { label: "Services & Ministries", href: "/services" },
  { label: "Events", href: "/events" },
  { label: "Contact Us", href: "/contact" },
] as const;

export const giveLink = { label: "Give", href: "/give" } as const;

export function pageTitle(pathname: string) {
  const path = pathname.replace(/\/+$/, "") || "/";
  const page = path === "/" ? undefined : [...navLinks, giveLink].find((link) => link.href === path);
  return page ? `${page.label} | ${siteName}` : siteName;
}
