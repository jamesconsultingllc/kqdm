import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const statements = [
  "We believe that the Bible, consisting of the Old and New Testaments, is the inspired, infallible, and authoritative Word of God. It is our final authority for faith, doctrine, and daily living. Through Scripture, God reveals His character, His promises, and His plan for humanity.",
  "We believe there is one true and living God, Creator of all things, eternally existing in three persons: God the Father, Jesus Christ the Son, and the Holy Spirit. These three are co-equal, co-eternal, and unified as one God.",
  "We believe that Jesus Christ is the Son of God, fully God and fully man. Through His death on the cross and His resurrection, He provides salvation, forgiveness of sins, healing, and eternal life to all who believe in Him.",
  "We believe the Holy Spirit is the very Spirit of God, present and active in the life of every believer. The Holy Spirit provides guidance, comfort, conviction, spiritual gifts, and power for holy living and effective service.",
  "We believe salvation is a gift of God’s grace, received through faith in Jesus Christ. It is not earned by works but freely given to all who repent and believe. Through salvation, lives are transformed, captives are set free, and believers are made new creations in Christ.",
  "We believe the Church is the body of Christ, called to worship God, disciple believers, and share the Gospel with the world. As a ministry family, we are committed to building the Kingdom of God here on earth and leading people into life-changing encounters with the Holy Spirit.",
  "At Kings & Queens Deliverance Ministries, we are committed to living out our faith with honor, truth, and integrity. We strive to reflect Christ in our homes, our community, and our daily lives as we pursue His glory and purpose.",
];

const StatementOfFaith = () => (
  <>
    <header className="page-shell pt-12 pb-12">
      <Link to="/about" className="button-text mb-8"><ArrowLeft size={16} /> About & Values</Link>
      <p className="eyebrow mb-4">What we believe</p>
      <h1 className="section-heading">Statement <em>of Faith.</em></h1>
    </header>
    <article className="bg-card section-space">
      <div className="page-shell max-w-3xl">
        <h2 className="section-heading mb-12">Standing Firm on <em>the Word of God</em></h2>
        <div className="space-y-8">
          {statements.map((statement, index) => (
            <p key={index} className="text-muted-foreground text-base md:text-lg leading-relaxed border-l-2 border-accent pl-6">{statement}</p>
          ))}
        </div>
      </div>
    </article>
  </>
);

export default StatementOfFaith;