import AboutSection from "@/components/AboutSection";
import ValuesSection from "@/components/ValuesSection";
import PageHeader from "@/components/PageHeader";
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";

const About = () => (
  <>
    <PageHeader eyebrow="Kings & Queens Deliverance Ministries" title={<>About <em>& Values.</em></>}>
      <Link to="/statement-of-faith" className="button-text mt-6">Read our Statement of Faith <ArrowUpRight size={18} /></Link>
    </PageHeader>
    <AboutSection />
    <ValuesSection />
  </>
);

export default About;