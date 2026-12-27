import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { contactSchema } from "@/lib/contact-schema";
import Contact from "./Contact";

type Turnstile = NonNullable<Window["turnstile"]>;
const turnstile = {
  render: vi.fn<Turnstile["render"]>(),
  reset: vi.fn<Turnstile["reset"]>(),
  remove: vi.fn<Turnstile["remove"]>(),
};
const scriptUrl = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const widget = () => turnstile.render.mock.lastCall[1];
const verify = (token: string) => act(() => widget().callback(token));
const group = () => screen.getByRole("group", { name: /Verification/ });
const announcement = () => within(group()).getByRole("status");
const missing = "Complete verification, then select Send message, or contact us by phone or email.";
const failedDelivery = "We couldn’t confirm your message was received. Your entries are still here. Complete verification again if prompted, then select Send message to retry. You can also contact us by phone or email.";
const unverifiedDelivery = "We couldn’t verify your submission. Your entries are still here: complete verification again, then select Send message to try again. You can also contact us by phone or email.";

function renderContact() {
  const post = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", post);
  render(<Contact />);
  return {
    post,
    first: screen.getByLabelText(/First name/),
    last: screen.getByLabelText(/Last name/),
    email: screen.getByLabelText(/Email/),
    phone: screen.getByLabelText(/Phone/),
    interest: screen.getByRole("checkbox", { name: "Planning A Visit" }),
    message: screen.getByLabelText(/Message/),
    submit: screen.getByRole("button", { name: "Send message" }),
  };
}

function fillContact(verified = true) {
  const form = renderContact();
  fireEvent.change(form.first, { target: { value: " Ana " } });
  fireEvent.change(form.last, { target: { value: " Díaz " } });
  fireEvent.change(form.email, { target: { value: "visitor@example.com" } });
  fireEvent.click(form.interest);
  fireEvent.change(form.message, { target: { value: " Service times? " } });
  if (verified) verify("synthetic-response");
  return form;
}

const scrollIntoView = vi.fn<HTMLElement["scrollIntoView"]>();

beforeEach(() => {
  vi.stubEnv("VITE_TURNSTILE_SITE_KEY", "synthetic-site-key");
  turnstile.render.mockReset().mockReturnValue("contact-widget");
  turnstile.reset.mockReset();
  turnstile.remove.mockReset();
  vi.stubGlobal("turnstile", turnstile);
  const original = HTMLElement.prototype.scrollIntoView;
  HTMLElement.prototype.scrollIntoView = scrollIntoView.mockClear();
  return () => { HTMLElement.prototype.scrollIntoView = original; };
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  document.querySelector(`script[src="${scriptUrl}"]`)?.remove();
});

describe("Contact", () => {
  it("does not load a script or send without public configuration", () => {
    vi.stubEnv("VITE_TURNSTILE_SITE_KEY", " ");
    const { post, submit } = fillContact(false);
    fireEvent.click(submit);
    expect(turnstile.render).not.toHaveBeenCalled();
    expect(document.querySelector(`script[src="${scriptUrl}"]`)).toBeNull();
    expect(group()).toHaveFocus();
    expect(group()).toHaveAccessibleDescription(/unavailable.*phone or email/);
    expect(post).not.toHaveBeenCalled();
  });

  it("distinguishes a local verification check from delivery and keeps the form available", async () => {
    const { post, message, submit } = fillContact();
    post.mockResolvedValueOnce(Response.json({ testVerified: true }));
    fireEvent.click(submit);
    const notice = await screen.findByText("Local verification passed. No message was sent.");
    expect(notice).toHaveAttribute("role", "status");
    expect(screen.queryByRole("heading", { name: /Thank you/ })).toBeNull();
    expect(message).toHaveValue(" Service times? ");
    expect(turnstile.reset).toHaveBeenCalledWith("contact-widget");
  });

  it("focuses verification only after its description is committed, on every missing attempt, without a duplicate announcement", () => {
    const { post, submit } = fillContact(false);
    const verification = group();
    const deliveryAlert = screen.getByRole("alert");
    const descriptionsAtFocus: string[] = [];
    verification.addEventListener("focus", () => {
      descriptionsAtFocus.push(document.getElementById(verification.getAttribute("aria-describedby") ?? "")?.textContent ?? "");
    });
    for (let attempt = 0; attempt < 2; attempt++) {
      submit.focus();
      fireEvent.click(submit);
      expect(verification).toHaveFocus();
    }
    expect(descriptionsAtFocus).toEqual([missing, missing]);
    expect(verification).toHaveAccessibleDescription(missing);
    expect(announcement()).toBeEmptyDOMElement();
    expect(deliveryAlert).toBeEmptyDOMElement();
    expect(post).not.toHaveBeenCalled();
  });

  it("keeps Retry focused through a delayed or failed script reload, then focuses the ready widget group", () => {
    vi.stubGlobal("turnstile", undefined);
    const { post, submit } = fillContact(false);
    const script = () => document.querySelector(`script[src="${scriptUrl}"]`);
    const status = announcement();
    expect(status).toBeEmptyDOMElement();
    fireEvent.error(script());
    expect(status).toHaveTextContent(/unavailable.*phone or email/);
    fireEvent.click(submit);
    expect(post).not.toHaveBeenCalled();
    const retry = screen.getByRole("button", { name: "Retry verification" });
    expect(retry).toHaveAttribute("type", "button");
    expect(retry).toHaveClass("min-h-6");
    expect(retry).not.toHaveAttribute("tabindex");
    retry.focus();
    fireEvent.click(retry);
    expect(retry).toHaveFocus();
    expect(retry).toHaveAttribute("aria-disabled", "true");
    expect(status).toHaveTextContent("Loading verification…");
    fireEvent.error(script());
    expect(retry).toHaveFocus();
    expect(retry).toHaveAttribute("aria-disabled", "false");
    expect(status).toHaveTextContent(/unavailable.*phone or email/);

    fireEvent.click(retry);
    vi.stubGlobal("turnstile", turnstile);
    fireEvent.load(script());
    expect(widget()).toMatchObject({
      sitekey: "synthetic-site-key", size: "compact", action: "contact", "response-field": false,
    });
    expect(group()).toHaveFocus();
    expect(retry).not.toBeInTheDocument();
    expect(status).toBeEmptyDOMElement();
    fireEvent.click(submit);
    expect(group()).toHaveFocus();
    expect(group()).toHaveAccessibleDescription(missing);
    expect(post).not.toHaveBeenCalled();
  });

  it("announces a noticeable first wait without Retry or moving focus, then clears it when the widget renders", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    vi.stubGlobal("turnstile", undefined);
    const { message } = renderContact();
    const status = announcement();
    message.focus();
    act(() => vi.advanceTimersByTime(999));
    expect(status).toBeEmptyDOMElement();
    act(() => vi.advanceTimersByTime(1));
    expect(status).toHaveTextContent("Loading verification…");
    expect(group()).toHaveAccessibleDescription("Loading verification…");
    expect(screen.queryByRole("button", { name: "Retry verification" })).toBeNull();
    expect(message).toHaveFocus();

    vi.stubGlobal("turnstile", turnstile);
    fireEvent.load(document.querySelector(`script[src="${scriptUrl}"]`));
    expect(turnstile.render).toHaveBeenCalledTimes(1);
    expect(status).toBeEmptyDOMElement();
    expect(group()).toHaveAccessibleDescription("");
    expect(message).toHaveFocus();
  });

  it("replaces a first wait with a concise failure and Retry, and stops waiting on unmount", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    vi.stubGlobal("turnstile", undefined);
    renderContact();
    const status = announcement();
    act(() => vi.advanceTimersByTime(1_000));
    fireEvent.error(document.querySelector(`script[src="${scriptUrl}"]`));
    expect(status).toHaveTextContent("Verification is unavailable. Select Retry verification, then Send message, or contact us by phone or email.");
    expect(screen.getByRole("button", { name: "Retry verification" })).toHaveAttribute("aria-disabled", "false");
    expect(document.body).toHaveFocus();
    cleanup();

    renderContact();
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    cleanup();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("does not move focus when the visitor leaves Retry before a delayed widget is ready", () => {
    vi.stubGlobal("turnstile", undefined);
    const { message } = fillContact(false);
    const script = () => document.querySelector(`script[src="${scriptUrl}"]`);
    fireEvent.error(script());
    const retry = screen.getByRole("button", { name: "Retry verification" });
    retry.focus();
    fireEvent.click(retry);
    message.focus();
    vi.stubGlobal("turnstile", turnstile);
    fireEvent.load(script());
    expect(turnstile.render).toHaveBeenCalledTimes(1);
    expect(retry).not.toBeInTheDocument();
    expect(message).toHaveFocus();
  });

  it("blocks expired, invalid and stale responses and ignores hidden response fields", async () => {
    const parse = vi.spyOn(contactSchema, "safeParse");
    const { post, first, submit } = fillContact();
    const old = widget();
    const status = announcement();
    const hidden = document.createElement("input");
    hidden.type = "hidden";
    hidden.name = "cf-turnstile-response";
    hidden.value = "not-from-callback";
    submit.closest("form").append(hidden);
    act(() => old["expired-callback"]());
    expect(status).toHaveTextContent(/expired.*phone or email/);
    fireEvent.click(submit);
    expect(group()).toHaveFocus();
    expect(group()).toHaveAccessibleDescription(/expired.*phone or email/);
    expect(first).toHaveValue(" Ana ");
    fireEvent.click(screen.getByRole("button", { name: "Retry verification" }));
    expect(turnstile.remove).toHaveBeenCalledWith("contact-widget");
    act(() => old.callback("stale"));
    fireEvent.click(submit);
    for (const value of ["", " ", "x".repeat(2049)]) {
      verify(value);
      fireEvent.click(submit);
      expect(status).toHaveTextContent(/failed.*phone or email/);
    }
    verify("short-lived");
    act(() => { widget()["error-callback"](); });
    fireEvent.click(submit);
    expect(post).not.toHaveBeenCalled();

    post.mockResolvedValueOnce(Response.json({ ok: true }));
    verify("x".repeat(2048));
    fireEvent.click(submit);
    expect(await screen.findByRole("heading", { name: /Thank you/ })).toHaveFocus();
    expect(JSON.parse(String(post.mock.calls[0][1].body))["cf-turnstile-response"]).toBe("x".repeat(2048));
    expect(parse).toHaveBeenCalled();
    for (const [input] of parse.mock.calls) expect(input).not.toHaveProperty("cf-turnstile-response");
  });

  it("associates inline errors and focuses the first invalid control in visual order", () => {
    const { post, first, last, email, interest, message, submit } = renderContact();
    expect(first).not.toHaveFocus();
    expect(first).toHaveAttribute("autocomplete", "given-name");
    expect(last).toHaveAttribute("autocomplete", "family-name");
    fireEvent.click(submit);
    expect(first).toHaveFocus();
    expect(first).toHaveAccessibleDescription("Please enter your first name.");
    expect(last).toHaveAccessibleDescription("Please enter your last name.");
    fireEvent.change(first, { target: { value: "Ana" } });
    expect(first).not.toHaveAttribute("aria-invalid", "true");
    fireEvent.click(submit);
    expect(last).toHaveFocus();
    fireEvent.change(last, { target: { value: "Díaz" } });
    fireEvent.change(email, { target: { value: "visitor@example.com" } });
    fireEvent.click(submit);
    expect(interest).toHaveFocus();
    expect(interest).toHaveAccessibleDescription("Please select at least one interest.");
    fireEvent.click(interest);
    fireEvent.click(submit);
    expect(message).toHaveFocus();
    expect(message).toHaveAccessibleDescription("Please enter your message.");
    expect(post).not.toHaveBeenCalled();
  });

  it("sends only one trimmed JSON request, locks edits, then focuses confirmation and resets", async () => {
    const { post, first, last, email, phone, interest, message, submit } = fillContact();
    fireEvent.click(screen.getByRole("checkbox", { name: "Giving" }));
    let complete: (response: Response) => void;
    post.mockReturnValue(new Promise((resolve) => { complete = resolve; }));
    submit.focus();
    fireEvent.click(submit);
    fireEvent.click(submit);
    expect(post).toHaveBeenCalledTimes(1);
    const [url, options] = post.mock.calls[0];
    expect(url).toBe("/api/contact");
    expect(options).toMatchObject({
      method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store", redirect: "error",
    });
    expect(JSON.parse(String(options.body))).toEqual({
      firstName: "Ana", lastName: "Díaz", email: "visitor@example.com", phone: "",
      interests: ["Planning A Visit", "Giving"], message: "Service times?", trap: "",
      "cf-turnstile-response": "synthetic-response",
    });
    for (const field of [first, last, email, phone, message]) expect(field).toHaveAttribute("readonly");
    expect(interest).toBeDisabled();
    expect(submit).toHaveAttribute("aria-disabled", "true");
    expect(submit).toHaveFocus();
    complete(Response.json({ ok: true }));
    const confirmation = await screen.findByRole("heading", { name: /Thank you/ });
    expect(confirmation).toHaveFocus();
    expect(confirmation).toHaveAccessibleDescription("Your message has been sent to Kings & Queens Deliverance Ministries.");
    expect(turnstile.reset).toHaveBeenCalledWith("contact-widget");
    expect(turnstile.remove).toHaveBeenCalledWith("contact-widget");
    fireEvent.click(screen.getByRole("button", { name: "Send another message" }));
    expect(turnstile.render).toHaveBeenCalledTimes(2);
    expect(screen.getByLabelText(/First name/)).toHaveFocus();
    for (const field of screen.getAllByRole("textbox")) expect(field).toHaveValue("");
    expect(screen.getByRole("checkbox", { name: "Giving" })).not.toBeChecked();
  });

  it("clears an accidentally filled hidden field without sending until a manual retry", async () => {
    const { post, first, last, email, interest, message, submit } = fillContact();
    const hidden = screen.getByLabelText("Leave this empty");
    fireEvent.change(hidden, { target: { value: "autofilled" } });
    post.mockResolvedValueOnce(Response.json({ ok: true }));
    submit.focus();
    fireEvent.click(submit);

    expect(post).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(failedDelivery);
    expect(hidden).toHaveValue("");
    expect(first).toHaveValue(" Ana ");
    expect(last).toHaveValue(" Díaz ");
    expect(email).toHaveValue("visitor@example.com");
    expect(interest).toBeChecked();
    expect(message).toHaveValue(" Service times? ");
    expect(submit).toHaveFocus();

    fireEvent.click(submit);
    expect(await screen.findByRole("heading", { name: /Thank you/ })).toHaveFocus();
    expect(post).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(post.mock.calls[0][1].body)).trap).toBe("");
  });

  it("does not scroll or move focus if the visitor leaves the submit button while sending", async () => {
    const { post, message, submit } = fillContact();
    post.mockResolvedValueOnce(Response.json({ ok: false }, { status: 503 }));
    submit.focus();
    fireEvent.click(submit);
    message.focus();
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(failedDelivery));
    expect(message).toHaveFocus();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("accepts a fresh callback on reset without moving focus or automatically resending", async () => {
    const { post, submit } = fillContact();
    post.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(Response.json({ ok: true }));
    turnstile.reset.mockImplementationOnce(() => widget().callback("refreshed"));
    submit.focus();
    fireEvent.click(submit);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(failedDelivery));
    expect(post).toHaveBeenCalledTimes(1);
    expect(submit).toHaveFocus();
    fireEvent.click(submit);
    expect(await screen.findByRole("heading", { name: /Thank you/ })).toHaveFocus();
    expect(JSON.parse(String(post.mock.calls[1][1].body))["cf-turnstile-response"]).toBe("refreshed");
  });

  it.each([
    ["verification failure", async () => Response.json({ error: "private detail" }, { status: 403 })],
    ["network failure", () => Promise.reject(new Error("private detail"))],
    ["unexpected status", async () => Response.json({ ok: true }, { status: 202 })],
    ["server error", async () => Response.json({ error: "private detail" }, { status: 500 })],
    ["malformed JSON", async () => new Response("{", { headers: { "Content-Type": "application/json" } })],
    ["wrong content type", async () => new Response('{"ok":true}')],
    ["unexpected body", async () => Response.json({ ok: "true", error: "private detail" })],
    ["conflicting response", async () => Response.json({ ok: true, error: "private detail" })],
  ] as const)("keeps entries for a manual retry after %s", async (scenario, response) => {
    const { post, first, last, email, phone, interest, message, submit } = fillContact();
    fireEvent.change(phone, { target: { value: "+1 555 0100" } });
    post.mockImplementationOnce(response).mockResolvedValueOnce(Response.json({ ok: true }));
    const alert = screen.getByRole("alert");
    expect(alert).toBeEmptyDOMElement();
    submit.focus();
    fireEvent.click(submit);
    verify("late-during-submit");
    await waitFor(() => expect(alert).not.toBeEmptyDOMElement());
    expect(screen.getByRole("alert")).toBe(alert);
    expect(alert.textContent).toBe(scenario === "verification failure" ? unverifiedDelivery : failedDelivery);
    expect(alert).not.toHaveTextContent("private detail");
    expect(announcement()).toBeEmptyDOMElement();
    expect(post).toHaveBeenCalledTimes(1);
    expect(first).toHaveValue(" Ana ");
    expect(last).toHaveValue(" Díaz ");
    expect(email).toHaveValue("visitor@example.com");
    expect(phone).toHaveValue("+1 555 0100");
    expect(interest).toBeChecked();
    expect(message).toHaveValue(" Service times? ");
    expect(message).not.toHaveAttribute("readonly");
    expect(submit).toHaveFocus();
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView.mock.contexts[0]).toContainElement(alert);
    expect(scrollIntoView.mock.contexts[0]).toContainElement(submit);
    expect(turnstile.reset).toHaveBeenCalledWith("contact-widget");
    fireEvent.click(submit);
    expect(post).toHaveBeenCalledTimes(1);
    verify("fresh-response");
    fireEvent.click(submit);
    expect(await screen.findByRole("heading", { name: /Thank you/ })).toHaveFocus();
    expect(post).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String(post.mock.calls[1][1].body))["cf-turnstile-response"]).toBe("fresh-response");
  });
});
