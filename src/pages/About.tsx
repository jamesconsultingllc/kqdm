import AboutSection from "@/components/AboutSection";
import ValuesSection from "@/components/ValuesSection";

const About = () => (
  <>
    <header className="page-shell pt-12 pb-8">
      <p className="eyebrow mb-4">Kings & Queens Deliverance Ministries</p>
      <h1 className="section-heading">About <em>& Values.</em></h1>
    </header>
    <AboutSection />
    <ValuesSection />
  </>
);

export default About;