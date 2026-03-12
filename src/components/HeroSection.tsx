import heroBg from "@/assets/hero-bg.jpg";

const HeroSection = () => {
  return (
    <section id="hero" className="relative min-h-screen flex items-center justify-center overflow-hidden">
      {/* Background */}
      <div className="absolute inset-0">
        <img src={heroBg} alt="" className="w-full h-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-b from-navy-dark/80 via-navy/70 to-navy-dark/90" />
      </div>

      {/* Content */}
      <div className="relative z-10 text-center px-4 max-w-4xl mx-auto">
        <p className="font-display italic text-accent text-xl md:text-2xl mb-4 animate-fade-up opacity-0" style={{ animationDelay: "0.2s" }}>
          Where the captives are set free
        </p>
        <h1 className="font-display text-4xl sm:text-5xl md:text-7xl font-bold text-primary-foreground leading-tight mb-6 animate-fade-up opacity-0" style={{ animationDelay: "0.4s" }}>
          Kings And Queens<br />Deliverance Ministries
        </h1>
        <p className="font-body text-primary-foreground/80 text-lg md:text-xl mb-10 max-w-2xl mx-auto animate-fade-up opacity-0" style={{ animationDelay: "0.6s" }}>
          Welcome, we greet you in the name of our Lord and Savior Jesus Christ.
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center animate-fade-up opacity-0" style={{ animationDelay: "0.8s" }}>
          <a
            href="#services"
            className="font-body font-semibold px-8 py-3.5 rounded-md bg-accent text-accent-foreground hover:bg-accent/90 transition-all shadow-gold text-sm"
          >
            JOIN US THIS SUNDAY
          </a>
          <a
            href="#give"
            className="font-body font-semibold px-8 py-3.5 rounded-md border-2 border-accent text-accent hover:bg-accent/10 transition-all text-sm"
          >
            GIVE NOW
          </a>
        </div>
      </div>

      {/* Bottom fade */}
      <div className="absolute bottom-0 left-0 right-0 h-24 bg-gradient-to-t from-background to-transparent" />
    </section>
  );
};

export default HeroSection;
