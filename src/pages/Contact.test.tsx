import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Contact from "./Contact";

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

function fillContact() {
  const form = renderContact();
  fireEvent.change(form.first, { target: { value: " Ana " } });
  fireEvent.change(form.last, { target: { value: " Díaz " } });
  fireEvent.change(form.email, { target: { value: "visitor@example.com" } });
  fireEvent.click(form.interest);
  fireEvent.change(form.message, { target: { value: " Service times? " } });
  return form;
}

const scrollIntoView = vi.fn<HTMLElement["scrollIntoView"]>();

beforeEach(() => {
  const original = HTMLElement.prototype.scrollIntoView;
  HTMLElement.prototype.scrollIntoView = scrollIntoView.mockClear();
  return () => { HTMLElement.prototype.scrollIntoView = original; };
});

afterEach(() => vi.unstubAllGlobals());

describe("Contact", () => {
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
    });
    for (const field of [first, last, email, phone, message]) expect(field).toHaveAttribute("readonly");
    expect(interest).toBeDisabled();
    expect(submit).toHaveAttribute("aria-disabled", "true");
    expect(submit).toHaveFocus();
    complete(Response.json({ ok: true }));
    const confirmation = await screen.findByRole("heading", { name: /Thank you/ });
    expect(confirmation).toHaveFocus();
    expect(confirmation).toHaveAccessibleDescription("Your message has been sent to Kings & Queens Deliverance Ministries.");
    fireEvent.click(screen.getByRole("button", { name: "Send another message" }));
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
    expect(screen.getByRole("alert")).toHaveTextContent("We couldn’t confirm your message was received. Please try again or contact us by phone or email.");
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
    await screen.findByText(/Please try again/);
    expect(message).toHaveFocus();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it.each([
    ["network failure", () => Promise.reject(new Error("private detail"))],
    ["unexpected status", async () => Response.json({ ok: true }, { status: 202 })],
    ["server error", async () => Response.json({ error: "private detail" }, { status: 500 })],
    ["malformed JSON", async () => new Response("{", { headers: { "Content-Type": "application/json" } })],
    ["wrong content type", async () => new Response('{"ok":true}')],
    ["unexpected body", async () => Response.json({ ok: "true", error: "private detail" })],
    ["conflicting response", async () => Response.json({ ok: true, error: "private detail" })],
  ] as const)("keeps entries for a manual retry after %s", async (_, response) => {
    const { post, first, last, email, phone, interest, message, submit } = fillContact();
    fireEvent.change(phone, { target: { value: "+1 555 0100" } });
    post.mockImplementationOnce(response).mockResolvedValueOnce(Response.json({ ok: true }));
    const alert = screen.getByRole("alert");
    expect(alert).toBeEmptyDOMElement();
    submit.focus();
    fireEvent.click(submit);
    await waitFor(() => expect(alert).toHaveTextContent(/Please try again/));
    expect(screen.getByRole("alert")).toBe(alert);
    expect(alert).not.toHaveTextContent("private detail");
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
    fireEvent.click(submit);
    expect(await screen.findByRole("heading", { name: /Thank you/ })).toHaveFocus();
    expect(post).toHaveBeenCalledTimes(2);
  });
});
