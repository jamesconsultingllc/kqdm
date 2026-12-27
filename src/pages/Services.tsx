import ServicesSection from "@/components/ServicesSection";
import MinistriesSection from "@/components/MinistriesSection";
import PageHeader from "@/components/PageHeader";

const Services = () => (
  <>
    <PageHeader eyebrow="Connect, Grow, and Serve" title={<>Services <em>& Ministries.</em></>} />
    <MinistriesSection />
    <ServicesSection />
  </>
);

export default Services;