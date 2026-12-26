import { describe, it, expect } from "vitest";
import { contactSchema } from "./contact-schema";

const valid = { name: "A Visitor", email: "visitor@example.com", phone: "", message: "Please tell me about your services.", interests: ["General Inquiry"], trap: "" };
describe("contact validation", () => {
  it("requires at least one of the six allowed interests and accepts multiple choices", () => {
    expect(contactSchema.safeParse({ ...valid, interests: [] }).success).toBe(false);
    expect(contactSchema.safeParse({ ...valid, interests: ["Unknown"] }).success).toBe(false);
    expect(contactSchema.safeParse({ ...valid, interests: ["Giving", "Giving"] }).success).toBe(false);
    const interests = ["Planning A Visit", "Joining A Ministry", "Prayer Request", "Giving", "Joining an Event", "General Inquiry"];
    for (const interest of interests) expect(contactSchema.safeParse({ ...valid, interests: [interest] }).success).toBe(true);
    expect(contactSchema.safeParse({ ...valid, interests }).success).toBe(true);
  });
  it("requires a name, a valid email, and a message", () => {
    expect(contactSchema.safeParse(valid).success).toBe(true);
    for (const change of [{ name: " " }, { email: "invalid" }, { message: " " }]) expect(contactSchema.safeParse({ ...valid, ...change }).success).toBe(false);
  });
  it("accepts an optional phone number but rejects invalid characters", () => {
    expect(contactSchema.safeParse({ ...valid, phone: "+1 (662) 507-5202" }).success).toBe(true);
    expect(contactSchema.safeParse({ ...valid, phone: "<script>" }).success).toBe(false);
  });
  it("trims input and enforces maximum field lengths", () => {
    expect(contactSchema.parse({ ...valid, name: " A Visitor " }).name).toBe("A Visitor");
    for (const change of [{ name: "x".repeat(101) }, { email: "x".repeat(256) + "@example.com" }, { phone: "1".repeat(31) }, { message: "x".repeat(5001) }]) expect(contactSchema.safeParse({ ...valid, ...change }).success).toBe(false);
  });
});