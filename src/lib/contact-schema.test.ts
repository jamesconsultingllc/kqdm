import { describe, it, expect } from "vitest";
import { contactSchema } from "./contact-schema";

const valid = { firstName: "A", lastName: "Visitor", email: "visitor@example.com", phone: "", message: "Please tell me about your services.", interests: ["General Inquiry"], trap: "" };
describe("contact validation", () => {
  it("requires at least one of the six allowed interests and accepts multiple choices", () => {
    expect(contactSchema.safeParse({ ...valid, interests: [] }).success).toBe(false);
    expect(contactSchema.safeParse({ ...valid, interests: ["Unknown"] }).success).toBe(false);
    expect(contactSchema.safeParse({ ...valid, interests: ["Giving", "Giving"] }).success).toBe(false);
    const interests = ["Planning A Visit", "Joining A Ministry", "Prayer Request", "Giving", "Joining an Event", "General Inquiry"];
    for (const interest of interests) expect(contactSchema.safeParse({ ...valid, interests: [interest] }).success).toBe(true);
    expect(contactSchema.safeParse({ ...valid, interests }).success).toBe(true);
  });
  it("requires both names, a valid email, and a message", () => {
    expect(contactSchema.safeParse(valid).success).toBe(true);
    for (const change of [{ firstName: " " }, { lastName: " " }, { email: "invalid" }, { message: " " }]) expect(contactSchema.safeParse({ ...valid, ...change }).success).toBe(false);
  });
  it("trims international names without changing their punctuation or script", () => {
    expect(contactSchema.parse({ ...valid, firstName: " 李 ", lastName: " García-O’Neill " }))
      .toMatchObject({ firstName: "李", lastName: "García-O’Neill" });
  });
  it.each(["firstName", "lastName", "phone"])("rejects controls and line breaks in %s before trimming", (field) => {
    for (const value of ["123\n", "\r123", "1\u00002", "1\u00852", "1\u20282", "1\u20292"]) {
      expect(contactSchema.safeParse({ ...valid, [field]: value }).success).toBe(false);
    }
  });
  it("trims optional phone numbers and rejects invalid characters", () => {
    expect(contactSchema.parse({ ...valid, phone: "   " }).phone).toBe("");
    expect(contactSchema.parse({ ...valid, phone: " +1 (662) 507-5202 " }).phone).toBe("+1 (662) 507-5202");
    expect(contactSchema.safeParse({ ...valid, phone: "<script>" }).success).toBe(false);
  });
  it("enforces maximum field lengths after trimming", () => {
    expect(contactSchema.safeParse({ ...valid, firstName: "x".repeat(100), lastName: "x".repeat(100), phone: "1".repeat(30) }).success).toBe(true);
    for (const change of [{ firstName: "x".repeat(101) }, { lastName: "x".repeat(101) }, { email: "x".repeat(256) + "@example.com" }, { phone: "1".repeat(31) }, { message: "x".repeat(5001) }]) expect(contactSchema.safeParse({ ...valid, ...change }).success).toBe(false);
  });
});