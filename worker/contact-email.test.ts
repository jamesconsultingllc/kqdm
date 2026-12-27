// @vitest-environment node
import { describe, expect, it } from "vitest";
import { ownerMessage } from "./contact-email";

const contact = {
  firstName: "<Ana>", lastName: "Rivera & Co", email: "visitor@example.org", phone: "+1 (555) 0100",
  interests: ["Prayer Request" as const], message: "Line one\n<script>alert(1)</script>\"quoted\"", trap: "",
};

describe("ownerMessage", () => {
  it("sends a branded HTML version with every visitor value escaped, plus the plain text version", () => {
    const { html, text, replyTo } = ownerMessage(["inbox@example.org"], contact, false) as EmailMessageBuilder & { html: string };
    expect(replyTo).toBe(contact.email);
    expect(text).toContain("Line one\n<script>");
    expect(html).toContain('<html lang="en">');
    expect(html).toContain("&lt;Ana&gt; Rivera &amp; Co");
    expect(html).toContain("Line one<br>&lt;script&gt;alert(1)&lt;/script&gt;&quot;quoted&quot;");
    expect(html).toContain('href="tel:+15550100"');
    expect(html).toContain('href="mailto:visitor@example.org"');
    expect(html).not.toMatch(/<script|<Ana>/);
    expect(html).not.toContain("ChMeetings profile not confirmed");
  });

  it("shows the staff notice when the ChMeetings profile could not be confirmed", () => {
    const { html, text } = ownerMessage(["inbox@example.org"], { ...contact, phone: "" }, true) as EmailMessageBuilder & { html: string };
    expect(text).toMatch(/^ChMeetings profile not confirmed/);
    expect(html).toContain("ChMeetings profile not confirmed");
    expect(html).toContain("Not provided");
  });
});
