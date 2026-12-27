import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Calendar, MapPin, Repeat } from "lucide-react";
import { churchToday, eventDateParts, fetchPublicEvents, formatEventDate, type PublicEvent } from "@/lib/public-events";

const contactLink = (
  <Link to="/contact" className="inline-block min-h-6 text-foreground underline underline-offset-4 hover:text-secondary">
    contact us
  </Link>
);

const WEB_ADDRESS = /https?:\/\/[^\s<>"]+/g;

// Leaves sentence punctuation, and a closing parenthesis that wraps the address, outside the link.
function trimAddress(address: string): string {
  let href = address;
  while (/[.,;:!?'"]$/.test(href) || (href.endsWith(")") && href.split("(").length < href.split(")").length)) {
    href = href.slice(0, -1);
  }
  return href;
}

function webUrl(href: string): URL | null {
  try {
    const url = new URL(href);
    return url.protocol === "http:" || url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

// Descriptions are plain text from the Worker. Web addresses become links; nothing is rendered as HTML.
const DescriptionText = ({ text }: { text: string }) => {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(WEB_ADDRESS)) {
    const href = trimAddress(match[0]);
    const url = webUrl(href);
    if (!url) continue;
    parts.push(text.slice(last, match.index), (
      <a key={match.index} href={url.href} target="_blank" rel="noopener noreferrer" aria-label={`${href} (opens in a new tab)`}
        className="text-foreground underline underline-offset-4 hover:text-secondary">
        {href}
      </a>
    ));
    last = match.index + href.length;
  }
  parts.push(text.slice(last));
  return <>{parts}</>;
};

const EventCard = ({ event }: { event: PublicEvent }) => {
  const { month, day } = eventDateParts(event.date);
  return (
    <li className="event-card grid md:grid-cols-[5fr_7fr] gap-6 md:gap-12 items-start">
      <div className="event-image overflow-hidden">
        {event.imageUrl ? (
          <img src={event.imageUrl} alt="" loading="lazy" decoding="async" className="w-full h-full object-contain" />
        ) : (
          <div aria-hidden="true" className="w-full h-full text-primary-foreground flex flex-col items-center justify-center">
            <span className="eyebrow text-accent">{month}</span>
            <span className="font-display text-7xl leading-none">{day}</span>
          </div>
        )}
      </div>
      <div className="event-info min-w-0 wrap-anywhere">
        <h3 className="font-display text-3xl font-medium text-foreground mb-4">{event.title}</h3>
        <div className="space-y-2 font-body text-muted-foreground">
          <p className="flex gap-2">
            <Calendar size={18} aria-hidden="true" className="shrink-0 mt-1 text-secondary" />
            <time dateTime={event.startTime ? `${event.date}T${event.startTime}` : event.date}>{formatEventDate(event)}</time>
          </p>
          {event.repeats && (
            <p className="flex gap-2">
              <Repeat size={18} aria-hidden="true" className="shrink-0 mt-1 text-secondary" />
              <span>{event.repeats}</span>
            </p>
          )}
          {event.location && (
            <p className="flex gap-2">
              <MapPin size={18} aria-hidden="true" className="shrink-0 mt-1 text-secondary" />
              <span>
                {event.location.name}
                {event.location.name && event.location.address && <br />}
                {event.location.address}
              </span>
            </p>
          )}
        </div>
        {event.description && (
          <p className="mt-5 max-w-prose font-body text-foreground/80 leading-relaxed whitespace-pre-line">
            <DescriptionText text={event.description} />
          </p>
        )}
      </div>
    </li>
  );
};

const EventsSection = () => {
  const { data, isPending, isError } = useQuery({
    queryKey: ["public-events"],
    queryFn: ({ signal }) => fetchPublicEvents(signal),
    staleTime: 5 * 60_000,
    refetchInterval: 5 * 60_000,
    retry: 1,
  });
  const today = churchToday();
  const events = isError ? [] : (data ?? []).filter((event) => event.endDate >= today);

  let status: ReactNode;
  if (isPending) status = "Loading events…";
  else if (isError) status = <>We couldn't load events right now. Please check back soon, or {contactLink} to learn more.</>;
  else if (events.length === 0) status = <>Check back soon for upcoming events, or {contactLink} to learn more.</>;
  else status = `${events.length} upcoming ${events.length === 1 ? "event" : "events"}`;

  return (
    <section id="events" aria-labelledby="events-heading" className="section-space bg-card events-section">
      <div className="page-shell">
        <div className="mb-12">
          <p className="eyebrow mb-5">Mark Your Calendar</p>
          <h2 id="events-heading" className="section-heading">
            Stay Connected <em>& Join Us.</em>
          </h2>
        </div>

        <p role="status" className={events.length ? "sr-only" : "font-body text-lg text-muted-foreground leading-relaxed max-w-2xl"}>
          {status}
        </p>

        {events.length > 0 && (
          <ul role="list" className="grid gap-14">
            {events.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
};

export default EventsSection;