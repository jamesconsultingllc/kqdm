import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type PageHeaderProps = {
  eyebrow: string;
  title: ReactNode;
  titleClassName?: string;
  children?: ReactNode;
};

// Purple title band shared by the inner pages; the home page has its own hero.
const PageHeader = ({ eyebrow, title, titleClassName, children }: PageHeaderProps) => (
  <header className="page-header">
    <div className="page-shell">
      <p className="eyebrow mb-4">{eyebrow}</p>
      <h1 tabIndex={-1} className={cn("section-heading scroll-my-2", titleClassName)}>{title}</h1>
      {children}
    </div>
  </header>
);

export default PageHeader;
