import AboutSection from "@/components/AboutSection";
import ValuesSection from "@/components/ValuesSection";
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";

const About = () => (
  <>
    <header className="page-shell pt-12 pb-8">
      <p className="eyebrow mb-4">Kings & Queens Deliverance Ministries</p>
      <h1 className="section-heading">About <em>& Values.</em></h1>
      <Link to="/statement-of-faith" className="button-text mt-6">Read our Statement of Faith <ArrowUpRight size={18} /></Link>
    </header>
    <AboutSection />
    <ValuesSection />
  </>
);

export default About;