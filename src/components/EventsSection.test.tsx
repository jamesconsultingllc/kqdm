import { act, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import EventsSection from "./EventsSection";

function renderWithResponse(response: () => Response) {
  vi.stubGlobal("fetch", vi.fn(async () => response()));
  const client = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <EventsSection />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return client;
}

const event = {
  id: "7",
  title: "Revival Night",
  description: "Worship and prayer.",
  date: "2099-05-03",
  endDate: "2099-05-03",
  startTime: "18:30",
  endTime: "20:00",
  repeats: null,
  location: null,
  imageUrl: null,
};

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("EventsSection", () => {
  it("lists upcoming events in church-local time and hides ones that have ended", async () => {
    // Midnight UTC is still Sunday evening in Arlington, during Revival Night.
    vi.setSystemTime(new Date("2099-05-04T00:00:00Z"));
    const past = { ...event, id: "1", title: "Last Year's Picnic", date: "2000-01-01", endDate: "2000-01-01" };
    renderWithResponse(() => Response.json({ events: [past, event], updatedAt: "now" }));

    const card = (await screen.findByRole("heading", { name: "Revival Night" })).closest("li") as HTMLElement;
    expect(within(card).getByText(/Sunday, May 3, 2099/)).toHaveTextContent("Sunday, May 3, 2099 · 6:30 PM – 8:00 PM");
    expect(screen.queryByText("Last Year's Picnic")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("1 upcoming event");
  });

  it("turns web addresses in a description into links that open in a new tab, without rendering HTML", async () => {
    const description = "Register at https://example.org/register. Details (https://example.org/info) or javascript:alert(1) <b>bold</b>";
    renderWithResponse(() => Response.json({ events: [{ ...event, description }], updatedAt: "now" }));
    const card = (await screen.findByRole("heading", { name: "Revival Night" })).closest("li") as HTMLElement;
    const links = within(card).getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual(["https://example.org/register", "https://example.org/info"]);
    expect(links[0]).toHaveAccessibleName("https://example.org/register (opens in a new tab)");
    for (const link of links) {
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
    expect(card.querySelector("b")).toBeNull();
    expect(within(card).getByText(/Register at/)).toHaveTextContent("Register at https://example.org/register. Details (https://example.org/info) or javascript:alert(1) <b>bold</b>");
  });

  it("invites visitors to check back when there are no events", async () => {
    renderWithResponse(() => Response.json({ events: [], updatedAt: "now" }));

    expect(await screen.findByText(/Check back soon for upcoming events/)).toHaveTextContent("Check back soon for upcoming events, or contact us to learn more.");
    expect(screen.getByRole("link", { name: "contact us" })).toHaveAttribute("href", "/contact");
  });

  it("explains when events can't be loaded", async () => {
    renderWithResponse(() => Response.json({ error: "Events are unavailable right now." }, { status: 503 }));

    expect(await screen.findByText(/couldn't load events/, {}, { timeout: 4000 })).toBeInTheDocument();
  });

  it("hides previously loaded cards when the server no longer has a usable calendar", async () => {
    let available = true;
    const client = renderWithResponse(() => available
      ? Response.json({ events: [event], updatedAt: "now" })
      : Response.json({ error: "Events unavailable" }, { status: 503 }));
    await screen.findByRole("heading", { name: event.title });
    available = false;
    await act(() => client.refetchQueries());
    expect(await screen.findByText(/couldn't load events/)).toBeVisible();
    expect(screen.queryByRole("heading", { name: event.title })).not.toBeInTheDocument();
  });
});
