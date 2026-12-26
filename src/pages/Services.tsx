import ServicesSection from "@/components/ServicesSection";
import MinistriesSection from "@/components/MinistriesSection";

const Services = () => (
  <>
    <header className="page-shell pt-12 pb-12">
      <p className="eyebrow mb-4">Connect, Grow, and Serve</p>
      <h1 className="section-heading">Services <em>& Ministries.</em></h1>
    </header>
    <ServicesSection />
    <MinistriesSection />
  </>
);

export default Services;