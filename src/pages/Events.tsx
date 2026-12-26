import EventsSection from "@/components/EventsSection";
import PageHeader from "@/components/PageHeader";

const Events = () => (
  <>
    <PageHeader eyebrow="Stay Connected" title={<>Upcoming <em>Events.</em></>} />
    <EventsSection />
  </>
);

export default Events;