const AboutSection = () => {
  return (
    <section id="about" className="py-24 bg-background">
      <div className="container mx-auto px-4">
        <div className="grid md:grid-cols-2 gap-16 items-center max-w-6xl mx-auto">
          <div>
            <p className="font-display italic text-secondary text-lg mb-2">Who we are</p>
            <h2 className="font-display text-4xl md:text-5xl font-bold text-foreground mb-6 leading-tight">
              Transforming Lives,<br />Building Believers.
            </h2>
            <div className="w-16 h-1 bg-accent rounded-full mb-6" />
          </div>
          <div>
            <p className="font-body text-muted-foreground leading-relaxed text-lg">
              Kings & Queens Deliverance Ministries is a ministry of faithful servants, united as a family to build the Kingdom of God here on earth. We are fierce, dedicated warriors on the front line of spiritual battles, bringing lost souls to Christ. Our mission is to house the glory, embrace our community with God's standard, and lead people into life-changing encounters with the Holy Spirit.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};

export default AboutSection;
